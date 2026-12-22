import type { JsonValue } from "@getpaseo/protocol/agent-types";
import {
  BUILTIN_BOT_BUILDER_ID,
  BUILTIN_VIDEO_BOT_ID,
  type AgentProfile,
} from "@getpaseo/protocol/messages";
import {
  materializeAgentProfile,
  type MaterializedAgentProfile,
} from "@/agent-profiles/internal/materialize-profile";

export const GENERAL_BOT_ID = "none";

export interface ActiveDraftAgentProfile {
  id: string;
  name: string;
  placeholder: string | null;
  skills: string[];
}

export interface DraftAgentProfileMetadata {
  agentProfileId: JsonValue;
  botSkills?: JsonValue;
}

export type DraftAgentProfileMetadataPatch = Record<keyof DraftAgentProfileMetadata, JsonValue>;

function profileSkills(profile: AgentProfile): string[] {
  return (profile.skills ?? []).filter((skill): skill is string => typeof skill === "string");
}

/**
 * An unset draft uses the bundled Video Studio Bot when its host offers it. When
 * the user has removed Video Studio, an unset draft stays on General rather than
 * resurrecting a Bot that is no longer on the host. A stored selection, including
 * "none" or a deleted Bot, is authoritative.
 */
export function resolveActiveDraftAgentProfile(
  profiles: readonly AgentProfile[] | null,
  metadata: Readonly<Record<string, JsonValue>>,
): AgentProfile | null {
  let selectedId: string | null = null;
  if (typeof metadata.agentProfileId === "string") {
    selectedId = metadata.agentProfileId;
  } else if (profiles?.some((profile) => profile.id === BUILTIN_VIDEO_BOT_ID)) {
    selectedId = BUILTIN_VIDEO_BOT_ID;
  }
  if (!selectedId || selectedId === GENERAL_BOT_ID || !profiles) {
    return null;
  }
  return profiles.find((profile) => profile.id === selectedId) ?? null;
}

export function readActiveDraftAgentProfile(
  profiles: readonly AgentProfile[] | null,
  metadata: Readonly<Record<string, JsonValue>>,
): ActiveDraftAgentProfile | null {
  const profile = resolveActiveDraftAgentProfile(profiles, metadata);
  if (!profile) {
    return null;
  }
  return {
    id: profile.id,
    name: profile.name,
    placeholder: profile.placeholder?.trim() || null,
    skills: profileSkills(profile),
  };
}

export function buildDraftAgentProfileMetadata(
  profile: ActiveDraftAgentProfile | null,
): DraftAgentProfileMetadataPatch {
  return profile
    ? { agentProfileId: profile.id, botSkills: profile.skills }
    : { agentProfileId: GENERAL_BOT_ID, botSkills: null };
}

export function buildDraftProfileComposerPlaceholder(
  placeholder: string | null | undefined,
): string | undefined {
  return placeholder?.trim() || undefined;
}

/**
 * The Bot a `/new?botId=` launch asks the draft to open with, or null when the
 * launch names none.
 */
export function normalizeInitialBotId(botId: string | null | undefined): string | null {
  const trimmed = botId?.trim() ?? "";
  return trimmed || null;
}

/** What seeding a launch's Bot puts into the draft. */
export interface InitialBotSeed {
  metadata: DraftAgentProfileMetadataPatch;
  /** A Bot's stored model, unless the Bot leaves model choice to the composer. */
  modelId: string | null;
  provider: string;
  options: NonNullable<AgentProfile["options"]>;
}

/**
 * Seeds a draft opened for a specific Bot (a Bot row's "New session"). Bot Builder
 * is deliberately left without its stored model: building Bots is the composer's
 * model choice to make, while its provider, prompt and options still apply.
 */
export function buildInitialBotSeed(input: {
  /** The launch's Bot. */
  botId: string;
  /** The Bot as stored on the host, once the host's profiles have loaded. */
  profile: AgentProfile;
}): InitialBotSeed {
  return {
    metadata: {
      agentProfileId: input.profile.id,
      botSkills: profileSkills(input.profile),
    },
    modelId:
      input.profile.id === BUILTIN_BOT_BUILDER_ID ? null : input.profile.model?.trim() || null,
    provider: input.profile.provider,
    options: { ...input.profile.options },
  };
}

/** A launch Bot still owed to the draft: the Bot as stored, and what to seed from it. */
export interface LaunchBotSeeding {
  profile: AgentProfile;
  seed: InitialBotSeed;
}

/**
 * The Bot a `/new?botId=` launch opens the draft with, and whether that launch still owes it.
 *
 * A launch without its own `draftId` shares one draft across every visit, so the draft can open
 * already holding the Bot the previous visit ended on, including General. The launch's Bot is
 * what the user asked for, so it replaces that selection. This object is the launch's memory of
 * having done so: `seed` returns the seeding once per launch and null afterwards, which is what
 * lets a model, provider, mode or thinking change keep the Bot the session belongs to.
 *
 * `clear` ends the claim when the user picks General, so Bots that load afterwards do not put
 * the launch's Bot back.
 */
export interface LaunchBotClaim {
  /** What to seed the draft with, or null when this launch owes nothing. */
  seed: (input: { profiles: readonly AgentProfile[] | null }) => LaunchBotSeeding | null;
  /** The user picked General. Ends the claim. */
  clear: () => void;
}

export function openLaunchBotClaim(initialBotId: string | null): LaunchBotClaim {
  let seededBotId: string | null = null;
  return {
    seed: ({ profiles }) => {
      if (profiles === null || initialBotId === null || seededBotId === initialBotId) {
        return null;
      }
      const profile = profiles.find((entry) => entry.id === initialBotId);
      if (!profile) {
        return null;
      }
      seededBotId = initialBotId;
      return { profile, seed: buildInitialBotSeed({ botId: profile.id, profile }) };
    },
    clear: () => {
      seededBotId = initialBotId;
    },
  };
}

/** Where a launch Bot's seed lands: the draft's form, its provider options, and its metadata. */
export interface LaunchBotSeedTarget {
  claim: LaunchBotClaim;
  /** The host's Bots, or null until they have loaded. */
  profiles: readonly AgentProfile[] | null;
  form: { applyProfileFromUser: (profile: MaterializedAgentProfile) => void };
  applyProfileOptions: (input: { provider: string; options: Record<string, unknown> }) => void;
  setMetadata: (patch: Record<string, JsonValue>) => void;
}

/**
 * Seeds the Bot a `/new?botId=` launch opened the draft with, once per launch.
 *
 * Returns whether it seeded. False once the launch has seeded its Bot or the user has picked
 * General, which is what lets the composer change the model, provider, mode or thinking without
 * the session losing the Bot it belongs to.
 */
export function seedLaunchBot(input: LaunchBotSeedTarget): boolean {
  const seeding = input.claim.seed({ profiles: input.profiles });
  if (seeding === null) {
    return false;
  }
  const { profile, seed } = seeding;
  input.form.applyProfileFromUser(
    materializeAgentProfile({ ...profile, model: seed.modelId ?? "" }),
  );
  input.applyProfileOptions({ provider: seed.provider, options: seed.options });
  input.setMetadata(seed.metadata);
  return true;
}

/** The composer controls a draft exposes for picking how an agent runs. */
export interface ComposerSelectionHandlers {
  /** The draft's provider now, which decides whether a picker row switches providers. */
  selectedProvider: string | null;
  onSelectMode: (modeId: string) => void;
  onSelectModel: (modelId: string) => void;
  /** Returns whether the provider accepted the switch. */
  onSelectProviderAndModel: (provider: string, modelId: string) => boolean;
  onSelectThinkingOption: (thinkingOptionId: string) => void;
}

/**
 * What the composer's mode, model, provider and thinking controls call, tied together with the
 * rule that none of them changes the Bot a draft belongs to.
 *
 * A Bot is the session's owning identity: its prompt, tools, skills and sidebar grouping. It is
 * not a preset that a later choice discards, and Bot Builder opens with no model so that the
 * composer has to pick one. Only choosing a Bot or choosing General writes the draft's Bot, and
 * those go through `applyDraftAgentProfile` and `clearDraftAgentProfile` instead. So every
 * handler here forwards to the form alone.
 */
export function resolveComposerSelections(input: ComposerSelectionHandlers): {
  selectMode: (modeId: string) => void;
  selectModel: (modelId: string) => void;
  selectProviderAndModel: (provider: string, modelId: string) => boolean;
  selectModelOrProvider: (provider: string, modelId: string) => void;
  selectThinkingOption: (thinkingOptionId: string) => void;
} {
  return {
    selectMode: input.onSelectMode,
    selectModel: input.onSelectModel,
    selectProviderAndModel: input.onSelectProviderAndModel,
    // The model picker names a provider with every row. A row on the current provider changes
    // the model alone, which keeps the provider's loaded models and mode.
    selectModelOrProvider: (provider, modelId) => {
      if (provider === input.selectedProvider) {
        input.onSelectModel(modelId);
        return;
      }
      input.onSelectProviderAndModel(provider, modelId);
    },
    selectThinkingOption: input.onSelectThinkingOption,
  };
}
