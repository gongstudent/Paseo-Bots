import { promises as fs } from "node:fs";
import { watch, type FSWatcher } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";
import type { Logger } from "pino";
import type { BotTrigger, BotTriggerInput } from "@getpaseo/protocol/messages";
import { writeJsonFileAtomic } from "../atomic-file.js";
import { expandUserPath } from "../path-utils.js";

export const DEFAULT_TRIGGER_DEBOUNCE_MS = 500;

function generateTriggerId(): string {
  return `trg_${randomBytes(6).toString("hex")}`;
}

/**
 * Matches a changed file against a trigger glob. Only simple patterns are supported —
 * `*` within one segment and `**` across segments — because trigger globs name files a
 * user types in a form, not full minimatch syntax.
 */
export function matchesTriggerGlob(relativeFile: string, glob: string | undefined): boolean {
  if (!glob?.trim()) return true;
  const pattern = glob.trim().replace(/\\/g, "/");
  const file = relativeFile.replace(/\\/g, "/");
  const fileSegments = file.split("/");
  const patternSegments = pattern.split("/");
  return matchSegments(fileSegments, patternSegments);
}

function matchSegments(file: string[], pattern: string[]): boolean {
  if (pattern.length === 0) return file.length === 0;
  const [head, ...rest] = pattern;
  if (head === "**") {
    for (let skip = 0; skip <= file.length; skip += 1) {
      if (matchSegments(file.slice(skip), rest)) return true;
    }
    return false;
  }
  if (file.length === 0) return false;
  return segmentMatches(file[0]!, head) && matchSegments(file.slice(1), rest);
}

function segmentMatches(segment: string, pattern: string): boolean {
  if (pattern === "*") return true;
  if (!pattern.includes("*")) return segment === pattern;
  const parts = pattern.split("*");
  let cursor = 0;
  for (const [index, part] of parts.entries()) {
    if (part.length === 0) continue;
    const found = segment.indexOf(part, cursor);
    if (found < 0) return false;
    if (index === 0 && found !== 0) return false;
    cursor = found + part.length;
  }
  const lastPart = parts[parts.length - 1]!;
  if (lastPart.length > 0 && !segment.endsWith(lastPart)) return false;
  return true;
}

/** Replaces `{{path}}`, `{{file}}`, `{{name}}`, and `{{dir}}` in a trigger's prompt template. */
export function renderTriggerPrompt(template: string, changedFile: string): string {
  const name = path.basename(changedFile);
  const parent = path.dirname(changedFile);
  const dir = parent === "." ? "" : path.basename(parent);
  return template
    .replaceAll("{{path}}", changedFile)
    .replaceAll("{{file}}", name)
    .replaceAll("{{name}}", name)
    .replaceAll("{{dir}}", dir);
}

export interface BotTriggerFireTarget {
  botId: string;
  prompt: string;
  /** The directory the trigger watches, where the fired session runs. */
  cwd: string;
  projectId?: string;
  /** Relative path of the file that triggered this fire (omitted for manual test runs). */
  matchedFile?: string;
}

export interface BotTriggerServiceOptions {
  paseoHome: string;
  logger: Logger;
  /** Launches the trigger's Bot with the rendered prompt; resolve() with no value on success. */
  fire: (target: BotTriggerFireTarget, trigger: BotTrigger) => Promise<void>;
  now?: () => Date;
}

interface ActiveWatch {
  watcher: FSWatcher;
  timer: NodeJS.Timeout | null;
  pending: Set<string>;
}

/**
 * Folder-watch triggers for Bots, persisted atomically in `$PASEO_HOME/bot-triggers.json`.
 * Each enabled trigger watches its `watchPath` with `fs.watch`, debounces bursts, matches the
 * changed file against the glob, then fires the bound Bot with the templated prompt. Trigger
 * state (`lastTriggeredAt`/`lastError`) persists with the same file.
 */
export class BotTriggerService {
  private readonly triggersFile: string;
  private readonly logger: Logger;
  private readonly fire: BotTriggerServiceOptions["fire"];
  private readonly now: () => Date;
  private triggers: BotTrigger[] = [];
  private readonly watches = new Map<string, ActiveWatch>();
  private readonly lastFiredHashes = new Map<string, string>();
  private writes: Promise<unknown> = Promise.resolve();
  private disposed = false;

  constructor(options: BotTriggerServiceOptions) {
    this.triggersFile = path.join(options.paseoHome, "bot-triggers.json");
    this.logger = options.logger.child({ module: "bot-triggers" });
    this.fire = options.fire;
    this.now = options.now ?? (() => new Date());
  }

  /** Loads persisted triggers and starts their watches. Called from daemon startup. */
  async start(): Promise<void> {
    this.triggers = await this.readTriggers();
    for (const trigger of this.triggers) {
      this.syncWatch(trigger);
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    for (const active of this.watches.values()) {
      active.timer?.close();
      active.watcher.close();
    }
    this.watches.clear();
    await this.writes;
  }

  async list(botId?: string): Promise<BotTrigger[]> {
    const triggers = [...this.triggers];
    return botId?.trim() ? triggers.filter((trigger) => trigger.botId === botId) : triggers;
  }

  async upsert(input: BotTriggerInput): Promise<BotTrigger> {
    const now = this.now().toISOString();
    const watchPath = expandUserPath(input.watchPath);
    const promptTemplate = input.promptTemplate.trim();
    if (!promptTemplate) throw new Error("promptTemplate is required");
    const existing = input.id ? this.triggers.find((t) => t.id === input.id) : undefined;
    const trigger: BotTrigger = {
      id: existing?.id ?? generateTriggerId(),
      botId: input.botId,
      ...(input.projectId ? { projectId: input.projectId } : {}),
      watchPath,
      ...(input.glob ? { glob: input.glob } : {}),
      ...(input.debounceMs !== undefined ? { debounceMs: input.debounceMs } : {}),
      promptTemplate,
      enabled: input.enabled ?? true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...(existing?.lastTriggeredAt ? { lastTriggeredAt: existing.lastTriggeredAt } : {}),
      ...(existing?.lastError ? { lastError: existing.lastError } : {}),
    };
    await this.persist((current) => {
      const next = current.filter((candidate) => candidate.id !== trigger.id);
      return [...next, trigger];
    });
    this.clearFiredHashes(trigger.id);
    this.syncWatch(trigger);
    return trigger;
  }

  async delete(triggerId: string): Promise<boolean> {
    let deleted = false;
    await this.persist((current) => {
      const next = current.filter((trigger) => {
        if (trigger.id !== triggerId) return true;
        deleted = true;
        return false;
      });
      return next;
    });
    this.stopWatch(triggerId);
    this.clearFiredHashes(triggerId);
    return deleted;
  }

  /** Fires a saved trigger once on demand so users can verify path and prompt without waiting for a file change. */
  async runNow(triggerId: string): Promise<BotTrigger> {
    const trigger = this.triggers.find((candidate) => candidate.id === triggerId);
    if (!trigger) {
      throw new Error(`No trigger has id '${triggerId}'`);
    }
    const sampleFile = trigger.glob?.trim() ? trigger.glob.trim() : "manual-test";
    const prompt = renderTriggerPrompt(trigger.promptTemplate, sampleFile);
    try {
      await this.fire(
        {
          botId: trigger.botId,
          prompt,
          cwd: trigger.watchPath,
          ...(trigger.projectId ? { projectId: trigger.projectId } : {}),
        },
        trigger,
      );
      await this.updateTrigger(trigger.id, {
        lastTriggeredAt: this.now().toISOString(),
        lastError: null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.updateTrigger(trigger.id, { lastError: message });
      throw error;
    }
    return this.triggers.find((candidate) => candidate.id === triggerId) ?? trigger;
  }

  private async persist(change: (current: BotTrigger[]) => BotTrigger[]): Promise<void> {
    const operation = async () => {
      this.triggers = change(this.triggers);
      await writeJsonFileAtomic(this.triggersFile, this.triggers);
    };
    this.writes = this.writes.then(operation).catch((error) => {
      this.logger.error({ err: error }, "Failed to persist bot triggers");
    });
    await this.writes;
  }

  private async readTriggers(): Promise<BotTrigger[]> {
    let raw: string;
    try {
      raw = await fs.readFile(this.triggersFile, "utf8");
    } catch {
      return [];
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as BotTrigger[]) : [];
    } catch {
      this.logger.warn("bot-triggers.json is unreadable; starting with no triggers");
      return [];
    }
  }

  /** A watch exists only while the trigger is enabled and its directory exists. */
  private syncWatch(trigger: BotTrigger): void {
    const active = this.watches.get(trigger.id);
    if (active) {
      active.timer?.close();
      active.watcher.close();
      this.watches.delete(trigger.id);
    }
    if (!trigger.enabled || this.disposed) return;
    let watcher: FSWatcher;
    try {
      watcher = watch(trigger.watchPath, { recursive: true });
    } catch (error) {
      this.logger.warn(
        { err: error, triggerId: trigger.id, watchPath: trigger.watchPath },
        "Cannot watch bot trigger path",
      );
      void this.recordTriggerError(trigger.id, `Cannot watch ${trigger.watchPath}`);
      return;
    }
    const state: ActiveWatch = { watcher, timer: null, pending: new Set() };
    this.watches.set(trigger.id, state);
    watcher.on("change", (_event, filename) => {
      if (typeof filename !== "string" || filename.length === 0) return;
      state.pending.add(filename);
      state.timer?.close();
      const debounce = trigger.debounceMs ?? DEFAULT_TRIGGER_DEBOUNCE_MS;
      state.timer = setTimeout(
        () => {
          state.timer = null;
          const files = [...state.pending];
          state.pending.clear();
          void this.handleChangedFiles(trigger, files);
        },
        Math.max(debounce, 1),
      );
    });
    watcher.on("error", (error) => {
      this.logger.warn({ err: error, triggerId: trigger.id }, "Bot trigger watch failed");
    });
  }

  private stopWatch(triggerId: string): void {
    const active = this.watches.get(triggerId);
    if (!active) return;
    active.timer?.close();
    active.watcher.close();
    this.watches.delete(triggerId);
  }

  private clearFiredHashes(triggerId: string): void {
    const prefix = `${triggerId}::`;
    for (const key of this.lastFiredHashes.keys()) {
      if (key.startsWith(prefix)) {
        this.lastFiredHashes.delete(key);
      }
    }
  }

  private async hashMatchedFile(absolutePath: string): Promise<string | null> {
    try {
      const stat = await fs.stat(absolutePath);
      if (!stat.isFile()) return null;
      const content = await fs.readFile(absolutePath);
      return createHash("sha256").update(content).digest("hex");
    } catch {
      return null;
    }
  }

  private async handleChangedFiles(trigger: BotTrigger, files: string[]): Promise<void> {
    if (this.disposed) return;
    const seen = new Set<string>();
    const matchedFiles: string[] = [];
    for (const file of files) {
      const normalized = path
        .relative(trigger.watchPath, path.resolve(trigger.watchPath, file))
        .replace(/\\/g, "/");
      if (!normalized || normalized.startsWith("..") || seen.has(normalized)) continue;
      if (matchesTriggerGlob(normalized, trigger.glob)) {
        seen.add(normalized);
        matchedFiles.push(normalized);
      }
    }
    if (matchedFiles.length === 0) return;
    for (const matched of matchedFiles) {
      if (this.disposed) return;
      const hash = await this.hashMatchedFile(path.resolve(trigger.watchPath, matched));
      if (hash === null) continue;
      const dedupKey = `${trigger.id}::${matched}`;
      if (this.lastFiredHashes.get(dedupKey) === hash) continue;
      this.lastFiredHashes.set(dedupKey, hash);
      const prompt = renderTriggerPrompt(trigger.promptTemplate, matched);
      try {
        await this.fire(
          {
            botId: trigger.botId,
            prompt,
            cwd: trigger.watchPath,
            matchedFile: matched,
            ...(trigger.projectId ? { projectId: trigger.projectId } : {}),
          },
          trigger,
        );
        await this.updateTrigger(trigger.id, {
          lastTriggeredAt: this.now().toISOString(),
          lastError: null,
        });
      } catch (error) {
        this.lastFiredHashes.delete(dedupKey);
        const message = error instanceof Error ? error.message : String(error);
        await this.updateTrigger(trigger.id, { lastError: message });
      }
    }
  }

  private async recordTriggerError(triggerId: string, message: string): Promise<void> {
    await this.updateTrigger(triggerId, { lastError: message });
  }

  private async updateTrigger(
    triggerId: string,
    patch: { lastTriggeredAt?: string; lastError?: string | null },
  ): Promise<void> {
    await this.persist((current) =>
      current.map((trigger) =>
        trigger.id === triggerId
          ? {
              ...trigger,
              ...(patch.lastTriggeredAt ? { lastTriggeredAt: patch.lastTriggeredAt } : {}),
              ...(patch.lastError !== undefined ? { lastError: patch.lastError } : {}),
              updatedAt: this.now().toISOString(),
            }
          : trigger,
      ),
    );
  }
}
