import type { JsonValue } from "@getpaseo/protocol/agent-types";
import type { AgentProfile } from "@getpaseo/protocol/messages";
import { beforeEach, describe, expect, it } from "vitest";
import { useDraftStore } from "@/stores/draft-store";
import {
  GENERAL_BOT_ID,
  buildDraftAgentProfileMetadata,
  buildDraftProfileComposerPlaceholder,
  buildInitialBotSeed,
  normalizeInitialBotId,
  openLaunchBotClaim,
  readActiveDraftAgentProfile,
  resolveActiveDraftAgentProfile,
  resolveComposerSelections,
  seedLaunchBot,
} from "./agent-profile";

const VIDEO: AgentProfile = {
  id: "video-studio",
  name: "Video Studio",
  provider: "claude",
  isBuiltin: true,
  skills: ["video-studio", "video-talkcraft"],
  placeholder: "  Describe the video.  ",
};

const CUSTOM: AgentProfile = {
  id: "custom",
  name: "Custom Bot",
  provider: "codex",
  skills: [],
  placeholder: "Ask about the code",
};

const BOT_BUILDER: AgentProfile = {
  id: "bot-builder",
  name: "Bot Builder",
  provider: "claude",
  model: "claude-opus-5",
  locked: true,
  skills: ["bot-workshop"],
  options: { web_search: true },
};

describe("draft agent profile", () => {
  it("defaults an unset draft to the bundled Video Studio Bot", () => {
    expect(resolveActiveDraftAgentProfile([CUSTOM, VIDEO], {})).toBe(VIDEO);
    expect(readActiveDraftAgentProfile([CUSTOM, VIDEO], {})).toEqual({
      id: "video-studio",
      name: "Video Studio",
      placeholder: "Describe the video.",
      skills: ["video-studio", "video-talkcraft"],
    });
  });

  it("keeps an explicit General choice from restoring the built-in default", () => {
    expect(
      resolveActiveDraftAgentProfile([VIDEO], {
        agentProfileId: GENERAL_BOT_ID,
      }),
    ).toBeNull();
  });

  it("uses a custom profile selected in the draft", () => {
    expect(
      resolveActiveDraftAgentProfile([CUSTOM, VIDEO], {
        agentProfileId: "custom",
      }),
    ).toBe(CUSTOM);
  });

  it("does not silently switch a stale profile selection to Video Studio", () => {
    expect(
      resolveActiveDraftAgentProfile([VIDEO], {
        agentProfileId: "deleted",
      }),
    ).toBeNull();
  });

  it("leaves drafts unchanged when the host has no Video Studio Bot", () => {
    expect(resolveActiveDraftAgentProfile([CUSTOM], {})).toBeNull();
    expect(resolveActiveDraftAgentProfile(null, {})).toBeNull();
  });

  it("stays on General after the user removes Video Studio", () => {
    expect(resolveActiveDraftAgentProfile([], {})).toBeNull();
    expect(readActiveDraftAgentProfile([], {})).toBeNull();
  });

  it("resolves a Bot a route opened the draft with", () => {
    const botBuilder: AgentProfile = {
      id: "bot-builder",
      name: "Bot Builder",
      provider: "claude",
      locked: true,
    };
    const selection = { agentProfileId: "bot-builder" };
    expect(resolveActiveDraftAgentProfile([VIDEO, botBuilder], selection)).toBe(botBuilder);
    expect(readActiveDraftAgentProfile([VIDEO, botBuilder], selection)).toEqual({
      id: "bot-builder",
      name: "Bot Builder",
      placeholder: null,
      skills: [],
    });
  });

  it("builds selection metadata and clears Bot skills for General", () => {
    expect(
      buildDraftAgentProfileMetadata({
        id: "custom",
        name: "Custom Bot",
        placeholder: null,
        skills: ["video-studio"],
      }),
    ).toEqual({ agentProfileId: "custom", botSkills: ["video-studio"] });
    expect(buildDraftAgentProfileMetadata(null)).toEqual({
      agentProfileId: GENERAL_BOT_ID,
      botSkills: null,
    });
  });

  it("uses only a non-empty trimmed placeholder as the composer override", () => {
    expect(buildDraftProfileComposerPlaceholder("  Describe a scene.  ")).toBe("Describe a scene.");
    expect(buildDraftProfileComposerPlaceholder("   ")).toBeUndefined();
    expect(buildDraftProfileComposerPlaceholder(null)).toBeUndefined();
  });
});

describe("initial Bot from a /new launch", () => {
  it("treats a blank or missing botId as no launch Bot", () => {
    expect(normalizeInitialBotId(undefined)).toBeNull();
    expect(normalizeInitialBotId("")).toBeNull();
    expect(normalizeInitialBotId("   ")).toBeNull();
    expect(normalizeInitialBotId("  video-studio ")).toBe("video-studio");
  });

  it("seeds the launch Bot's provider, model, options and skills", () => {
    const seed = buildInitialBotSeed({
      botId: VIDEO.id ?? "video-studio",
      profile: {
        ...VIDEO,
        model: "  claude-opus-5  ",
        options: { web_search: true },
      },
    });
    expect(seed).toEqual({
      metadata: { agentProfileId: "video-studio", botSkills: ["video-studio", "video-talkcraft"] },
      modelId: "claude-opus-5",
      provider: "claude",
      options: { web_search: true },
    });
  });

  it("leaves the model to the composer when launching Bot Builder", () => {
    const seed = buildInitialBotSeed({
      botId: "bot-builder",
      profile: {
        id: "bot-builder",
        name: "Bot Builder",
        provider: "claude",
        model: "claude-opus-5",
        locked: true,
        systemPrompt: "Design Bots.",
      },
    });
    expect(seed.modelId).toBeNull();
    expect(seed.provider).toBe("claude");
    expect(seed.metadata.agentProfileId).toBe("bot-builder");
    expect(seed.metadata.botSkills).toEqual([]);
  });

  it("seeds no model when the Bot names none", () => {
    expect(buildInitialBotSeed({ botId: CUSTOM.id ?? "custom", profile: CUSTOM }).modelId).toBe(
      null,
    );
  });
});

describe("seeding a launch Bot over a shared draft", () => {
  const CUSTOM_WITH_MODEL: AgentProfile = { ...CUSTOM, model: "gpt-5.4" };
  const profiles = [VIDEO, CUSTOM_WITH_MODEL, BOT_BUILDER];

  it("seeds the launch Bot with the provider, options and skills it is stored with", () => {
    // Bot Builder leaves the model to the composer, so its stored model is not seeded.
    expect(openLaunchBotClaim("bot-builder").seed({ profiles })).toEqual({
      profile: BOT_BUILDER,
      seed: {
        metadata: { agentProfileId: "bot-builder", botSkills: ["bot-workshop"] },
        modelId: null,
        provider: "claude",
        options: { web_search: true },
      },
    });
  });

  it("seeds a custom Bot with its stored model", () => {
    expect(openLaunchBotClaim("custom").seed({ profiles })?.seed).toEqual({
      metadata: { agentProfileId: "custom", botSkills: [] },
      modelId: "gpt-5.4",
      provider: "codex",
      options: {},
    });
  });

  it("waits for the host's Bots to load", () => {
    expect(openLaunchBotClaim("bot-builder").seed({ profiles: null })).toBeNull();
  });

  it("seeds nothing when the launch names no Bot", () => {
    expect(openLaunchBotClaim(null).seed({ profiles })).toBeNull();
  });

  it("leaves the draft alone when the launch names a Bot the host does not have", () => {
    expect(openLaunchBotClaim("deleted-bot").seed({ profiles })).toBeNull();
  });
});

describe("a launch's Bot claim", () => {
  const profiles = [VIDEO, { ...CUSTOM, model: "gpt-5.4" }];

  it("is spent by seeding its Bot, so the draft then owns its Bot choice", () => {
    const claim = openLaunchBotClaim("custom");
    expect(claim.seed({ profiles })?.seed.metadata.agentProfileId).toBe("custom");
    // Nothing the draft does afterwards owes the launch another seed.
    expect(claim.seed({ profiles })).toBeNull();
  });

  it("is not spent while the host's Bots are still loading", () => {
    const claim = openLaunchBotClaim("custom");
    expect(claim.seed({ profiles: null })).toBeNull();
    expect(claim.seed({ profiles })?.seed.metadata.agentProfileId).toBe("custom");
  });

  it("does not claim a draft that names no Bot", () => {
    expect(openLaunchBotClaim(null).seed({ profiles })).toBeNull();
  });

  it("ends when the user picks General, so the launch's Bot does not return", () => {
    const claim = openLaunchBotClaim("custom");
    claim.seed({ profiles });
    claim.clear();
    expect(claim.seed({ profiles })).toBeNull();
  });

  it("ends on General before the host's Bots load", () => {
    // Bots that load later must not replace the General the user already chose.
    const claim = openLaunchBotClaim("custom");
    claim.clear();
    expect(claim.seed({ profiles })).toBeNull();
  });

  it("starts fresh for each launch", () => {
    // A later launch of the same Bot seeds again: each visit is what the user asked for.
    openLaunchBotClaim("custom").seed({ profiles });
    expect(openLaunchBotClaim("custom").seed({ profiles })?.seed.metadata.agentProfileId).toBe(
      "custom",
    );
  });
});

describe("seeding a launch Bot into a shared draft", () => {
  const DRAFT_KEY = "new-workspace";
  const profiles = [VIDEO, BOT_BUILDER];
  const botBuilderWrites = [
    "form:bot-builder:claude:default",
    'options:claude:{"web_search":true}',
  ];

  /** The draft's form and provider options, recording what a seed writes, in order. */
  function openDraftForm() {
    const written: string[] = [];
    return {
      written,
      form: {
        applyProfileFromUser: (profile: { id?: string; provider: string; modelId: string }) => {
          written.push(
            `form:${profile.id ?? "general"}:${profile.provider}:${profile.modelId || "default"}`,
          );
        },
      },
      applyProfileOptions: (input: { provider: string; options: Record<string, unknown> }) => {
        written.push(`options:${input.provider}:${JSON.stringify(input.options)}`);
      },
      setMetadata: (patch: Record<string, JsonValue>) => {
        useDraftStore.getState().patchDraftMetadata({ draftKey: DRAFT_KEY, patch });
      },
    };
  }

  function readMetadata(): Record<string, JsonValue> {
    return useDraftStore.getState().metadataByDraftKey[DRAFT_KEY] ?? {};
  }

  function openTarget(claim: ReturnType<typeof openLaunchBotClaim>) {
    const draft = openDraftForm();
    return {
      draft,
      target: {
        claim,
        profiles,
        form: draft.form,
        applyProfileOptions: draft.applyProfileOptions,
        setMetadata: draft.setMetadata,
      },
    };
  }

  beforeEach(() => {
    useDraftStore.setState({ metadataByDraftKey: {} });
  });

  it("replaces the General an earlier visit left in the shared draft", () => {
    useDraftStore
      .getState()
      .patchDraftMetadata({ draftKey: DRAFT_KEY, patch: { agentProfileId: GENERAL_BOT_ID } });
    const { draft, target } = openTarget(openLaunchBotClaim("bot-builder"));

    expect(seedLaunchBot(target)).toBe(true);

    expect(readMetadata()).toEqual({ agentProfileId: "bot-builder", botSkills: ["bot-workshop"] });
    // Bot Builder leaves the model to the composer, so the form keeps the provider's default.
    expect(draft.written).toEqual(botBuilderWrites);
  });

  it("replaces another Bot an earlier visit left in the shared draft", () => {
    useDraftStore.getState().patchDraftMetadata({
      draftKey: DRAFT_KEY,
      patch: { agentProfileId: "video-studio", botSkills: ["video-studio"] },
    });
    const { target } = openTarget(openLaunchBotClaim("bot-builder"));

    expect(seedLaunchBot(target)).toBe(true);

    expect(readMetadata()).toEqual({ agentProfileId: "bot-builder", botSkills: ["bot-workshop"] });
  });

  it("seeds once per launch, so a catalog change keeps the Bot and the choices made after it", () => {
    const { draft, target } = openTarget(openLaunchBotClaim("bot-builder"));
    expect(seedLaunchBot(target)).toBe(true);
    // The user changes the model in the composer; the host's catalog refreshes in response.
    useDraftStore.getState().patchDraftMetadata({ draftKey: DRAFT_KEY, patch: { custom: 1 } });

    expect(seedLaunchBot(target)).toBe(false);

    expect(readMetadata()).toEqual({
      agentProfileId: "bot-builder",
      botSkills: ["bot-workshop"],
      custom: 1,
    });
    expect(draft.written).toEqual(botBuilderWrites);
  });

  it("keeps General for the rest of the launch once the user picks it", () => {
    const claim = openLaunchBotClaim("bot-builder");
    const { draft, target } = openTarget(claim);
    expect(seedLaunchBot(target)).toBe(true);

    // The user picks General. A catalog refresh afterwards must not bring the Bot back.
    claim.clear();
    useDraftStore.getState().patchDraftMetadata({
      draftKey: DRAFT_KEY,
      patch: { agentProfileId: GENERAL_BOT_ID, botSkills: null },
    });
    expect(seedLaunchBot(target)).toBe(false);

    expect(readMetadata()).toEqual({ agentProfileId: GENERAL_BOT_ID });
    expect(draft.written).toEqual(botBuilderWrites);
  });

  it("keeps General that the user picked before the host's Bots loaded", () => {
    const claim = openLaunchBotClaim("bot-builder");
    const { draft, target } = openTarget(claim);
    expect(seedLaunchBot({ ...target, profiles: null })).toBe(false);

    claim.clear();
    useDraftStore.getState().patchDraftMetadata({
      draftKey: DRAFT_KEY,
      patch: { agentProfileId: GENERAL_BOT_ID, botSkills: null },
    });
    expect(seedLaunchBot(target)).toBe(false);

    expect(readMetadata()).toEqual({ agentProfileId: GENERAL_BOT_ID });
    expect(draft.written).toEqual([]);
  });
});

describe("composer selections and the draft's Bot", () => {
  const DRAFT_KEY = "new-workspace";

  function seedBotBuilderDraft() {
    // The draft holds Bot Builder the way the hook writes a draft's Bot.
    const active = readActiveDraftAgentProfile([BOT_BUILDER], { agentProfileId: BOT_BUILDER.id });
    useDraftStore.setState({ metadataByDraftKey: {} });
    useDraftStore.getState().patchDraftMetadata({
      draftKey: DRAFT_KEY,
      patch: buildDraftAgentProfileMetadata(active),
    });
  }

  /** The draft's composer controls, backed by the draft store like the real composer is. */
  function openComposerControls(selectedProvider: string | null) {
    const written: string[] = [];
    const handlers = {
      selectedProvider,
      onSelectMode: (modeId: string) => {
        written.push(`mode:${modeId}`);
      },
      onSelectModel: (modelId: string) => {
        written.push(`model:${modelId}`);
      },
      onSelectProviderAndModel: (provider: string, modelId: string) => {
        written.push(`provider:${provider}:${modelId}`);
        return true;
      },
      onSelectThinkingOption: (thinkingOptionId: string) => {
        written.push(`thinking:${thinkingOptionId}`);
      },
    };
    return {
      written,
      selections: resolveComposerSelections(handlers),
      // The one writer of Bot metadata a composer control is given.
      setMetadata: (patch: Record<string, JsonValue>) => {
        useDraftStore.getState().patchDraftMetadata({ draftKey: DRAFT_KEY, patch });
      },
    };
  }

  function readBot(): Record<string, JsonValue> {
    const metadata = useDraftStore.getState().metadataByDraftKey[DRAFT_KEY] ?? {};
    const { agentProfileId, botSkills } = metadata;
    return { agentProfileId, botSkills };
  }

  beforeEach(() => {
    useDraftStore.setState({ metadataByDraftKey: {} });
  });

  it("keeps the Bot through the model, provider, mode and thinking the user picks", () => {
    seedBotBuilderDraft();
    const composer = openComposerControls(BOT_BUILDER.provider);

    // The user launched Bot Builder and then chose how it runs.
    composer.selections.selectProviderAndModel("antigravity", "gemini-helium");
    composer.selections.selectMode("full-access");
    composer.selections.selectThinkingOption("high");
    composer.selections.selectModel("gemini-helium");

    expect(composer.written).toEqual([
      "provider:antigravity:gemini-helium",
      "mode:full-access",
      "thinking:high",
      "model:gemini-helium",
    ]);
    expect(readBot()).toEqual({ agentProfileId: "bot-builder", botSkills: ["bot-workshop"] });
  });

  it("routes a picker row on the current provider to the model alone", () => {
    const composer = openComposerControls("claude");

    composer.selections.selectModelOrProvider("claude", "claude-opus-5");
    composer.selections.selectModelOrProvider("antigravity", "gemini-helium");

    expect(composer.written).toEqual(["model:claude-opus-5", "provider:antigravity:gemini-helium"]);
  });

  it("treats a picker row as a provider switch while no provider is selected", () => {
    const composer = openComposerControls(null);

    composer.selections.selectModelOrProvider("claude", "claude-opus-5");

    expect(composer.written).toEqual(["provider:claude:claude-opus-5"]);
  });

  it("reports when the provider refuses the switch", () => {
    const selections = resolveComposerSelections({
      selectedProvider: "claude",
      onSelectMode: () => undefined,
      onSelectModel: () => undefined,
      onSelectProviderAndModel: () => false,
      onSelectThinkingOption: () => undefined,
    });

    expect(selections.selectProviderAndModel("antigravity", "gemini-helium")).toBe(false);
  });
});
