import { useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import Play from "lucide-react-native/icons/play";
import Sparkles from "lucide-react-native/icons/sparkles";
import type { AgentProfile, BotTrigger, BotTriggerInput } from "@getpaseo/client";
import { AdaptiveModalSheet } from "@/components/adaptive-modal-sheet";
import { SettingsAddRow, SettingsCard, SettingsRow } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { Field, FormTextInput } from "@/components/ui/form-field";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { mutedIconColorMapping } from "@/components/ui/icon-color";
import { Pill } from "@/components/ui/pill";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/contexts/toast-context";
import { useSessionStore } from "@/stores/session-store";
import { useBotApi } from "../internal/bot-api";
import { openBotTriggersModel, type TriggerFormState } from "../internal/bot-operation-models";
import { useBotOperationModel } from "../internal/use-bot-operation-model";
import { BotModalBody, BotModalFooter, useBotSheetHeader } from "./bot-modal-chrome";
import { BotPipelineSection } from "./bot-pipeline-section";

const ThemedLoadingSpinner = withUnistyles(LoadingSpinner);

type TriggerModel = ReturnType<typeof openBotTriggersModel>;

const GLOB_PRESETS = [
  "content/**/00-topic.ready",
  "content/**/01-content.ready",
  "topics/*.md",
  "content/**/voiceover*.txt",
  "*.md",
  "output/*.mp4",
] as const;

const DEBOUNCE_PRESETS = [
  { label: "500ms", value: 500 },
  { label: "1s", value: 1000 },
  { label: "3s", value: 3000 },
  { label: "5s", value: 5000 },
] as const;

const PROMPT_VARS = ["{{path}}", "{{name}}", "{{dir}}"] as const;

interface RecommendedTemplate {
  glob: string;
  debounceMs: number;
  promptTemplate: string;
}

function getRecommendedTemplate(botId: string): RecommendedTemplate {
  if (botId === "content-studio") {
    return {
      glob: "content/**/00-topic.ready",
      debounceMs: 3000,
      promptTemplate:
        "检测到选题就绪信号：{{path}}（任务：{{dir}}）。\n请先读取 content/{{dir}}/pipeline.json 和 content/{{dir}}/00-topic-brief.md（以及 content/VOICE.md，如存在）。若 pipeline.json 中 autoRun 为 true，请以直通模式执行 Content Studio 全流程（跳过 Stage 3/6 人工确认），产出 01-research.md、02-outline.md、voiceover-clean.txt、video-handoff.md、03-qa-report.md；全部校验通过后，最后写入 content/{{dir}}/01-content.ready 交给 Video Studio。",
    };
  }
  if (botId === "video-studio") {
    return {
      glob: "content/**/01-content.ready",
      debounceMs: 3000,
      promptTemplate:
        "检测到内容就绪信号：{{path}}（任务：{{dir}}）。\n请先读取 content/{{dir}}/pipeline.json、content/{{dir}}/voiceover-clean.txt 和 content/{{dir}}/video-handoff.md。若 pipeline.json 中 autoRun 为 true，请直接按参数（未指定音色时使用 Breezeblue 默认音色）完成配音、分镜渲染、字幕合成与成片自检，输出到 output/{{dir}}/，并写入 content/{{dir}}/02-video.done（附成片路径与质检结论）。",
    };
  }
  if (botId === "topic-scout") {
    return {
      glob: "topics/*.md",
      debounceMs: 3000,
      promptTemplate:
        "检测到选题文件更新：{{path}}。\n请补充可核验的一手来源链接与反差切入点，标注 [待核实] 项后等待我确认。",
    };
  }
  return {
    glob: "*.md",
    debounceMs: 3000,
    promptTemplate: "检测到文件更新：{{path}}（{{name}}）。请读取并给出处理方案，确认后再执行。",
  };
}

interface ProjectQuickOption {
  id: string;
  label: string;
  rootPath: string;
}

function QuickChip({
  label,
  active,
  disabled,
  onSelect,
  testID,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onSelect: () => void;
  testID?: string;
}): ReactElement {
  return (
    <Pill label={label} raised={active} disabled={disabled} onPress={onSelect} testID={testID} />
  );
}

function ProjectChip({
  option,
  active,
  disabled,
  onPick,
}: {
  option: ProjectQuickOption;
  active: boolean;
  disabled: boolean;
  onPick: (rootPath: string) => void;
}): ReactElement {
  const handlePress = useCallback(() => onPick(option.rootPath), [onPick, option.rootPath]);
  return (
    <QuickChip
      label={option.label}
      active={active}
      disabled={disabled}
      onSelect={handlePress}
      testID={`bot-trigger-project-${option.id}`}
    />
  );
}

function GlobChip({
  pattern,
  active,
  disabled,
  onPick,
}: {
  pattern: string;
  active: boolean;
  disabled: boolean;
  onPick: (pattern: string) => void;
}): ReactElement {
  const handlePress = useCallback(() => onPick(pattern), [onPick, pattern]);
  return <QuickChip label={pattern} active={active} disabled={disabled} onSelect={handlePress} />;
}

function DebounceChip({
  label,
  value,
  active,
  disabled,
  onPick,
}: {
  label: string;
  value: number;
  active: boolean;
  disabled: boolean;
  onPick: (value: number) => void;
}): ReactElement {
  const handlePress = useCallback(() => onPick(value), [onPick, value]);
  return <QuickChip label={label} active={active} disabled={disabled} onSelect={handlePress} />;
}

function PromptVarChip({
  token,
  disabled,
  onInsert,
}: {
  token: string;
  disabled: boolean;
  onInsert: (token: string) => void;
}): ReactElement {
  const handlePress = useCallback(() => onInsert(token), [onInsert, token]);
  return <QuickChip label={`+ ${token}`} disabled={disabled} onSelect={handlePress} />;
}

function TriggerEditor({
  botId,
  editing,
  pending,
  projects,
  model,
}: {
  botId: string;
  editing: BotTriggerInput;
  pending: boolean;
  projects: readonly ProjectQuickOption[];
  model: TriggerModel;
}): ReactElement {
  const { t } = useTranslation();
  const [watchResetKey, setWatchResetKey] = useState(0);
  const [globResetKey, setGlobResetKey] = useState(0);
  const [debounceResetKey, setDebounceResetKey] = useState(0);
  const [promptResetKey, setPromptResetKey] = useState(0);

  const setWatchPath = useCallback(
    (watchPath: string) => model.updateEditing({ watchPath }),
    [model],
  );
  const pickWatchPath = useCallback(
    (watchPath: string) => {
      model.updateEditing({ watchPath });
      setWatchResetKey((k) => k + 1);
    },
    [model],
  );
  const setGlob = useCallback((glob: string) => model.updateEditing({ glob }), [model]);
  const pickGlob = useCallback(
    (glob: string) => {
      model.updateEditing({ glob });
      setGlobResetKey((k) => k + 1);
    },
    [model],
  );
  const setDebounce = useCallback(
    (value: string) => model.updateEditing({ debounceMs: Number(value) || 0 }),
    [model],
  );
  const pickDebounce = useCallback(
    (debounceMs: number) => {
      model.updateEditing({ debounceMs });
      setDebounceResetKey((k) => k + 1);
    },
    [model],
  );
  const setPrompt = useCallback(
    (promptTemplate: string) => model.updateEditing({ promptTemplate }),
    [model],
  );
  const insertPromptVar = useCallback(
    (token: string) => {
      const current = editing.promptTemplate ?? "";
      const next =
        current && !current.endsWith(" ") && !current.endsWith("\n")
          ? `${current} ${token}`
          : `${current}${token}`;
      model.updateEditing({ promptTemplate: next });
      setPromptResetKey((k) => k + 1);
    },
    [editing.promptTemplate, model],
  );
  const applyTemplate = useCallback(() => {
    const preset = getRecommendedTemplate(botId);
    model.updateEditing({
      glob: preset.glob,
      debounceMs: preset.debounceMs,
      promptTemplate: preset.promptTemplate,
    });
    setGlobResetKey((k) => k + 1);
    setDebounceResetKey((k) => k + 1);
    setPromptResetKey((k) => k + 1);
  }, [botId, model]);
  const setEnabled = useCallback((enabled: boolean) => model.updateEditing({ enabled }), [model]);
  const save = useCallback(() => void model.save(), [model]);

  return (
    <SettingsCard key={editing.id ?? "new"}>
      <View style={styles.editor}>
        <Field label={t("botEnhancements.triggers.watchPath")}>
          <FormTextInput
            initialValue={editing.watchPath}
            resetKey={watchResetKey}
            onChangeText={setWatchPath}
            placeholder={t("botEnhancements.triggers.watchPathPlaceholder")}
            editable={!pending}
          />
          {projects.length > 0 ? (
            <View style={styles.chipRow}>
              <Text style={styles.chipLabel}>{t("botEnhancements.triggers.projectQuickPick")}</Text>
              {projects.map((option) => (
                <ProjectChip
                  key={option.id}
                  option={option}
                  active={editing.watchPath === option.rootPath}
                  disabled={pending}
                  onPick={pickWatchPath}
                />
              ))}
            </View>
          ) : null}
        </Field>
        <Field label={t("botEnhancements.triggers.glob")}>
          <FormTextInput
            initialValue={editing.glob ?? ""}
            resetKey={globResetKey}
            onChangeText={setGlob}
            placeholder={t("botEnhancements.triggers.globPlaceholder")}
            editable={!pending}
          />
          <View style={styles.chipRow}>
            {GLOB_PRESETS.map((pattern) => (
              <GlobChip
                key={pattern}
                pattern={pattern}
                active={editing.glob === pattern}
                disabled={pending}
                onPick={pickGlob}
              />
            ))}
          </View>
        </Field>
        <Field label={t("botEnhancements.triggers.debounceMs")}>
          <FormTextInput
            initialValue={String(editing.debounceMs ?? 3000)}
            resetKey={debounceResetKey}
            onChangeText={setDebounce}
            placeholder={t("botEnhancements.triggers.debouncePlaceholder")}
            keyboardType="numeric"
            editable={!pending}
          />
          <View style={styles.chipRow}>
            {DEBOUNCE_PRESETS.map((preset) => (
              <DebounceChip
                key={preset.value}
                label={preset.label}
                value={preset.value}
                active={(editing.debounceMs ?? 3000) === preset.value}
                disabled={pending}
                onPick={pickDebounce}
              />
            ))}
          </View>
        </Field>
        <Field label={t("botEnhancements.triggers.promptTemplate")}>
          <View style={styles.chipRow}>
            <Text style={styles.chipLabel}>{t("botEnhancements.triggers.insertVars")}</Text>
            {PROMPT_VARS.map((token) => (
              <PromptVarChip
                key={token}
                token={token}
                disabled={pending}
                onInsert={insertPromptVar}
              />
            ))}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={Sparkles}
              disabled={pending}
              onPress={applyTemplate}
              testID="bot-trigger-apply-template"
            >
              {t("botEnhancements.triggers.applyTemplate")}
            </Button>
          </View>
          <FormTextInput
            initialValue={editing.promptTemplate}
            resetKey={promptResetKey}
            onChangeText={setPrompt}
            placeholder={t("botEnhancements.triggers.promptPlaceholder")}
            editable={!pending}
            multiline
            numberOfLines={4}
          />
        </Field>
        <SettingsRow label={t("botEnhancements.triggers.enabled")}>
          <Switch value={editing.enabled !== false} onValueChange={setEnabled} disabled={pending} />
        </SettingsRow>
        <View style={styles.editorActions}>
          <Button variant="ghost" onPress={model.cancelEdit} disabled={pending}>
            {t("common.actions.cancel")}
          </Button>
          <Button variant="default" loading={pending} onPress={save} testID="bot-trigger-save">
            {t("botEnhancements.triggers.save")}
          </Button>
        </View>
      </View>
    </SettingsCard>
  );
}

function TriggerRow({
  trigger,
  pending,
  model,
  onRun,
}: {
  trigger: BotTrigger;
  pending: boolean;
  model: TriggerModel;
  onRun: (triggerId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const edit = useCallback(() => model.startEdit(trigger), [model, trigger]);
  const remove = useCallback(() => void model.remove(trigger.id), [model, trigger.id]);
  const run = useCallback(() => onRun(trigger.id), [onRun, trigger.id]);
  const toggle = useCallback(
    (enabled: boolean) => void model.toggleEnabled(trigger, enabled),
    [model, trigger],
  );
  const title = trigger.glob ? `${trigger.watchPath} · ${trigger.glob}` : trigger.watchPath;
  const statusText = trigger.lastTriggeredAt
    ? t("botEnhancements.triggers.lastTriggered", {
        time: new Date(trigger.lastTriggeredAt).toLocaleString(),
      })
    : t("botEnhancements.triggers.neverTriggered");
  return (
    <View style={styles.rowContainer}>
      <SettingsRow label={title} hint={trigger.promptTemplate}>
        <Switch value={trigger.enabled} onValueChange={toggle} disabled={pending} />
      </SettingsRow>
      <View style={styles.rowMeta}>
        <Text style={styles.metaText} numberOfLines={1}>
          {statusText}
        </Text>
        <View style={styles.triggerActions}>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={Play}
            disabled={pending}
            onPress={run}
            testID={`bot-trigger-run-${trigger.id}`}
          >
            {t("botEnhancements.triggers.runNow")}
          </Button>
          <Button variant="ghost" size="sm" disabled={pending} onPress={edit}>
            {t("botEnhancements.triggers.edit")}
          </Button>
          <Button variant="ghost" size="sm" disabled={pending} onPress={remove}>
            {t("botEnhancements.triggers.delete")}
          </Button>
        </View>
      </View>
      {trigger.lastError ? <Text style={styles.error}>{trigger.lastError}</Text> : null}
    </View>
  );
}

export function BotTriggersModal({
  serverId,
  visible,
  bot,
  projectId,
  onClose,
  onSchedule,
}: {
  serverId: string;
  visible: boolean;
  bot: AgentProfile;
  projectId?: string;
  onClose: () => void;
  onSchedule: (bot: AgentProfile) => void;
}): ReactElement | null {
  const api = useBotApi(serverId);
  if (!visible || !api) return null;
  return (
    <BotTriggersContent
      key={`${bot.id}:${projectId ?? "all"}`}
      serverId={serverId}
      api={api}
      bot={bot}
      projectId={projectId}
      onClose={onClose}
      onSchedule={onSchedule}
    />
  );
}

function BotTriggersContent({
  serverId,
  api,
  bot,
  projectId,
  onClose,
  onSchedule,
}: {
  serverId: string;
  api: NonNullable<ReturnType<typeof useBotApi>>;
  bot: AgentProfile;
  projectId?: string;
  onClose: () => void;
  onSchedule: (bot: AgentProfile) => void;
}): ReactElement {
  const { t } = useTranslation();
  const toast = useToast();
  const rawProjects = useSessionStore((state) => state.sessions[serverId]?.projects);
  const projects = useMemo<ProjectQuickOption[]>(() => {
    if (!rawProjects) return [];
    const seen = new Set<string>();
    const options: ProjectQuickOption[] = [];
    for (const project of rawProjects.values()) {
      const rootPath = project.projectRootPath?.trim();
      if (!rootPath || seen.has(rootPath)) continue;
      seen.add(rootPath);
      options.push({
        id: project.projectId,
        label: project.projectCustomName || project.projectDisplayName || rootPath,
        rootPath,
      });
    }
    return options;
  }, [rawProjects]);

  const { model, state } = useBotOperationModel<TriggerFormState, TriggerModel>(() =>
    openBotTriggersModel({ botId: bot.id, projectId, api }),
  );
  useEffect(() => {
    void model.load();
  }, [model]);
  const pending = state.status === "pending";
  const editing = state.editing;
  const errorMessage = state.errorCode
    ? state.error || t(`botEnhancements.triggers.${state.errorCode}Error`)
    : null;
  const header = useBotSheetHeader(t("botEnhancements.triggers.title"), bot.name);
  const schedule = useCallback(() => onSchedule(bot), [bot, onSchedule]);
  const handleRun = useCallback(
    (triggerId: string) => {
      void (async () => {
        const ok = await model.run(triggerId);
        if (ok) {
          toast.show(t("botEnhancements.triggers.runSuccess"), { variant: "success" });
        }
      })();
    },
    [model, t, toast],
  );
  const handlePipelineInstalled = useCallback(() => {
    void model.load();
  }, [model]);
  const footer = useMemo(
    () => (
      <BotModalFooter
        cancelLabel={t("common.actions.close")}
        confirmLabel={t("botEnhancements.triggers.schedule")}
        onCancel={onClose}
        onConfirm={schedule}
        pending={pending}
        confirmTestID="bot-schedule"
      />
    ),
    [onClose, pending, schedule, t],
  );
  return (
    <AdaptiveModalSheet
      visible
      header={header}
      onClose={onClose}
      footer={footer}
      desktopMaxWidth={640}
      testID="bot-triggers-modal"
    >
      <BotModalBody>
        {pending ? <ThemedLoadingSpinner size="small" uniProps={mutedIconColorMapping} /> : null}
        {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
        {editing ? (
          <TriggerEditor
            botId={bot.id}
            editing={editing}
            pending={pending}
            projects={projects}
            model={model}
          />
        ) : (
          <>
            <BotPipelineSection
              api={api}
              projects={projects}
              onInstalled={handlePipelineInstalled}
            />
            <SettingsCard>
              {state.triggers.length === 0 ? (
                <SettingsRow label={t("botEnhancements.triggers.empty")} />
              ) : (
                state.triggers.map((trigger) => (
                  <TriggerRow
                    key={trigger.id}
                    trigger={trigger}
                    pending={pending}
                    model={model}
                    onRun={handleRun}
                  />
                ))
              )}
              <SettingsAddRow
                label={t("botEnhancements.triggers.add")}
                onPress={model.startCreate}
              />
            </SettingsCard>
          </>
        )}
      </BotModalBody>
    </AdaptiveModalSheet>
  );
}

const styles = StyleSheet.create((theme) => ({
  editor: { padding: theme.spacing[3], gap: theme.spacing[3] },
  editorActions: { flexDirection: "row", justifyContent: "flex-end", gap: theme.spacing[2] },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing[1.5],
    marginTop: theme.spacing[1],
  },
  chipLabel: { color: theme.colors.foregroundExtraMuted, fontSize: theme.fontSize.sm },
  rowContainer: { paddingBottom: theme.spacing[2] },
  rowMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
  },
  metaText: {
    color: theme.colors.foregroundExtraMuted,
    fontSize: theme.fontSize.sm,
    flexShrink: 1,
  },
  triggerActions: { flexDirection: "row", alignItems: "center", gap: theme.spacing[1] },
  error: { color: theme.colors.statusDanger, fontSize: theme.fontSize.sm },
}));
