import { promises as fs } from "node:fs";
import path from "node:path";
import type { BotPipelineRun, BotPipelineStepStatus } from "@getpaseo/protocol/messages";

const MAX_PIPELINE_RUNS = 50;

const CONTENT_ARTIFACT_FILES = [
  "01-research.md",
  "02-outline.md",
  "voiceover-clean.txt",
  "video-handoff.md",
  "03-qa-report.md",
] as const;

interface PipelineManifest {
  slug?: unknown;
  title?: unknown;
  autoRun?: unknown;
  stage?: unknown;
  status?: unknown;
  aspectRatio?: unknown;
  duration?: unknown;
  outputPath?: unknown;
}

interface PipelineErrorFile {
  stage?: unknown;
  reason?: unknown;
}

interface VideoDoneFile {
  outputPath?: unknown;
  completedAt?: unknown;
}

async function readJsonSafe<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? (parsed as T) : null;
  } catch {
    return null;
  }
}

async function statMtimeMs(filePath: string): Promise<number | null> {
  try {
    const stat = await fs.stat(filePath);
    return stat.mtimeMs;
  } catch {
    return null;
  }
}

async function exists(filePath: string): Promise<boolean> {
  return (await statMtimeMs(filePath)) !== null;
}

async function findOutputVideo(watchPath: string, slug: string): Promise<string | null> {
  const outputDir = path.join(watchPath, "output", slug);
  try {
    const entries = await fs.readdir(outputDir, { withFileTypes: true });
    const mp4 = entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".mp4"))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b))[0];
    return mp4 ? path.posix.join("output", slug, mp4) : null;
  } catch {
    return null;
  }
}

async function hasOutputFiles(watchPath: string, slug: string): Promise<boolean> {
  try {
    const entries = await fs.readdir(path.join(watchPath, "output", slug));
    return entries.length > 0;
  } catch {
    return false;
  }
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function deriveStepStatuses(input: {
  errorStage?: string;
  hasTopicBrief: boolean;
  hasTopicReady: boolean;
  hasContentWork: boolean;
  hasContentReady: boolean;
  hasVideoDone: boolean;
  hasOutput: boolean;
}): {
  topicStatus: BotPipelineStepStatus;
  contentStatus: BotPipelineStepStatus;
  videoStatus: BotPipelineStepStatus;
} {
  let topicStatus: BotPipelineStepStatus = "pending";
  if (input.errorStage === "topic") topicStatus = "error";
  else if (input.hasTopicReady || input.hasTopicBrief) topicStatus = "done";

  let contentStatus: BotPipelineStepStatus = "pending";
  if (input.errorStage === "content") contentStatus = "error";
  else if (input.hasContentReady) contentStatus = "done";
  else if (input.hasContentWork) contentStatus = "running";

  let videoStatus: BotPipelineStepStatus = "pending";
  if (input.errorStage === "video") videoStatus = "error";
  else if (input.hasVideoDone) videoStatus = "done";
  else if (input.hasOutput) videoStatus = "running";

  return { topicStatus, contentStatus, videoStatus };
}

function deriveOverallStatus(input: {
  hasError: boolean;
  hasVideoDone: boolean;
  manifestStatus?: unknown;
  hasAnyActivity: boolean;
}): BotPipelineRun["status"] {
  if (input.hasError) return "error";
  if (input.hasVideoDone || input.manifestStatus === "completed") return "completed";
  if (input.hasAnyActivity) return "running";
  return "pending";
}

function deriveStage(input: {
  manifestStage?: string;
  errorStage?: string;
  hasVideoDone: boolean;
  hasContentReady: boolean;
  hasTopicReady: boolean;
}): string {
  if (input.manifestStage) return input.manifestStage;
  if (input.errorStage) return `${input.errorStage}_error`;
  if (input.hasVideoDone) return "done";
  if (input.hasContentReady) return "content_ready";
  if (input.hasTopicReady) return "topic_ready";
  return "pending";
}

function applyManifestExtras(
  run: BotPipelineRun,
  manifest: PipelineManifest | null,
  doneFile: VideoDoneFile | null,
  errorFile: PipelineErrorFile | null,
  outputMp4: string | null,
): void {
  const aspectRatio = readOptionalString(manifest?.aspectRatio);
  const duration = readOptionalString(manifest?.duration);
  const outputPath =
    readOptionalString(doneFile?.outputPath) ??
    readOptionalString(manifest?.outputPath) ??
    outputMp4 ??
    undefined;
  const errorReason = readOptionalString(errorFile?.reason);
  if (aspectRatio) run.aspectRatio = aspectRatio;
  if (duration) run.duration = duration;
  if (outputPath) run.outputPath = outputPath;
  if (errorReason) run.error = errorReason;
}

function buildRunRecord(input: {
  watchPath: string;
  slug: string;
  manifest: PipelineManifest | null;
  errorFile: PipelineErrorFile | null;
  doneFile: VideoDoneFile | null;
  hasTopicBrief: boolean;
  hasTopicReady: boolean;
  hasContentWork: boolean;
  hasContentReady: boolean;
  hasVideoDone: boolean;
  outputMp4: string | null;
  hasOutput: boolean;
  maxMtime: number;
}): BotPipelineRun {
  const { manifest, errorFile, doneFile } = input;
  const errorStage = readOptionalString(errorFile?.stage);
  const steps = deriveStepStatuses({
    errorStage,
    hasTopicBrief: input.hasTopicBrief,
    hasTopicReady: input.hasTopicReady,
    hasContentWork: input.hasContentWork,
    hasContentReady: input.hasContentReady,
    hasVideoDone: input.hasVideoDone,
    hasOutput: input.hasOutput || Boolean(input.outputMp4),
  });
  const hasAnyActivity = [
    input.hasTopicReady,
    input.hasTopicBrief,
    input.hasContentWork,
    input.hasContentReady,
    input.hasOutput,
  ].some(Boolean);
  const run: BotPipelineRun = {
    slug: input.slug,
    title: readOptionalString(manifest?.title) ?? input.slug,
    watchPath: input.watchPath,
    stage: deriveStage({
      manifestStage: readOptionalString(manifest?.stage),
      errorStage,
      hasVideoDone: input.hasVideoDone,
      hasContentReady: input.hasContentReady,
      hasTopicReady: input.hasTopicReady,
    }),
    status: deriveOverallStatus({
      hasError: Boolean(errorFile),
      hasVideoDone: input.hasVideoDone,
      manifestStatus: manifest?.status,
      hasAnyActivity,
    }),
    autoRun: manifest?.autoRun === true,
    topicStatus: steps.topicStatus,
    contentStatus: steps.contentStatus,
    videoStatus: steps.videoStatus,
    updatedAt: new Date(input.maxMtime).toISOString(),
  };
  applyManifestExtras(run, manifest, doneFile, errorFile, input.outputMp4);
  return run;
}

async function readRunDirectory(watchPath: string, slug: string): Promise<BotPipelineRun | null> {
  const runDir = path.join(watchPath, "content", slug);
  const markerFiles = [
    "pipeline.json",
    "00-topic-brief.md",
    "00-topic.ready",
    "01-content.ready",
    "02-video.done",
    "pipeline.error.json",
  ];
  const mtimes = await Promise.all(markerFiles.map((file) => statMtimeMs(path.join(runDir, file))));
  const validMtimes = mtimes.filter((value): value is number => value !== null);
  if (validMtimes.length === 0) return null;

  const [manifest, errorFile, doneFile, hasContentWork, outputMp4, hasOutput] = await Promise.all([
    readJsonSafe<PipelineManifest>(path.join(runDir, "pipeline.json")),
    readJsonSafe<PipelineErrorFile>(path.join(runDir, "pipeline.error.json")),
    readJsonSafe<VideoDoneFile>(path.join(runDir, "02-video.done")),
    Promise.all(CONTENT_ARTIFACT_FILES.map((file) => exists(path.join(runDir, file)))).then(
      (results) => results.some(Boolean),
    ),
    findOutputVideo(watchPath, slug),
    hasOutputFiles(watchPath, slug),
  ]);

  return buildRunRecord({
    watchPath,
    slug,
    manifest,
    errorFile,
    doneFile,
    hasTopicBrief: mtimes[1] !== null,
    hasTopicReady: mtimes[2] !== null,
    hasContentWork,
    hasContentReady: mtimes[3] !== null,
    hasVideoDone: mtimes[4] !== null,
    outputMp4,
    hasOutput,
    maxMtime: Math.max(...validMtimes),
  });
}

/**
 * Scans `<watchPath>/content/*` across the supplied directories and derives live progress for
 * every content-to-video pipeline run without mutating disk state.
 */
export async function scanBotPipelineRuns(
  watchPaths: readonly string[],
): Promise<BotPipelineRun[]> {
  const uniquePaths = [...new Set(watchPaths.map((entry) => entry.trim()).filter(Boolean))];
  const runs: BotPipelineRun[] = [];
  for (const watchPath of uniquePaths) {
    const contentDir = path.join(watchPath, "content");
    let entries;
    try {
      entries = await fs.readdir(contentDir, { withFileTypes: true });
    } catch {
      continue;
    }
    const dirs = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    const scanned = await Promise.all(dirs.map((slug) => readRunDirectory(watchPath, slug)));
    for (const run of scanned) {
      if (run) runs.push(run);
    }
  }
  return runs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, MAX_PIPELINE_RUNS);
}
