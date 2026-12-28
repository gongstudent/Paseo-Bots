import { useCallback, useEffect, useState, type ReactElement } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleCheck from "lucide-react-native/icons/circle-check";
import CircleDashed from "lucide-react-native/icons/circle-dashed";
import Clock from "lucide-react-native/icons/clock";
import RefreshCcw from "lucide-react-native/icons/refresh-ccw";
import Zap from "lucide-react-native/icons/zap";
import type { BotPipelineRun, BotPipelineStepStatus } from "@getpaseo/client";
import { SettingsCard } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { mutedIconColorMapping } from "@/components/ui/icon-color";
import { Pill } from "@/components/ui/pill";
import { useToast } from "@/contexts/toast-context";
import type { useBotApi } from "../internal/bot-api";

const ThemedLoadingSpinner = withUnistyles(LoadingSpinner);
const REFRESH_ICON = <RefreshCcw size={13} />;
const ZAP_ICON = <Zap size={13} />;

export interface PipelineProjectOption {
  id: string;
  label: string;
  rootPath: string;
}

function stepStatusLabelKey(status: BotPipelineStepStatus): string {
  switch (status) {
    case "done":
      return "botEnhancements.pipeline.statusCompleted";
    case "running":
      return "botEnhancements.pipeline.statusRunning";
    case "error":
      return "botEnhancements.pipeline.statusError";
    default:
      return "botEnhancements.pipeline.statusPending";
  }
}

function runStatusLabelKey(status: BotPipelineRun["status"]): string {
  switch (status) {
    case "completed":
      return "botEnhancements.pipeline.statusCompleted";
    case "running":
      return "botEnhancements.pipeline.statusRunning";
    case "error":
      return "botEnhancements.pipeline.statusError";
    default:
      return "botEnhancements.pipeline.statusPending";
  }
}

function StepIcon({ status }: { status: BotPipelineStepStatus }): ReactElement {
  if (status === "done") return <CircleCheck size={13} color="#22c55e" />;
  if (status === "running") return <Clock size={13} color="#3b82f6" />;
  if (status === "error") return <CircleAlert size={13} color="#ef4444" />;
  return <CircleDashed size={13} color="#6b7280" />;
}

function getStepContainerStyle(status: BotPipelineStepStatus) {
  switch (status) {
    case "done":
      return styles.stepDone;
    case "running":
      return styles.stepRunning;
    case "error":
      return styles.stepError;
    default:
      return styles.stepPending;
  }
}

function getRunBadgeStyle(status: BotPipelineRun["status"]) {
  switch (status) {
    case "completed":
      return styles.badgeDone;
    case "running":
      return styles.badgeRunning;
    case "error":
      return styles.badgeError;
    default:
      return styles.badgePending;
  }
}

function PipelineStepChip({
  label,
  status,
}: {
  label: string;
  status: BotPipelineStepStatus;
}): ReactElement {
  const { t } = useTranslation();
  return (
    <View style={[styles.stepChip, getStepContainerStyle(status)]}>
      <StepIcon status={status} />
      <Text style={styles.stepText} numberOfLines={1}>
        {label} · {t(stepStatusLabelKey(status))}
      </Text>
    </View>
  );
}

function PipelineRunCard({ run }: { run: BotPipelineRun }): ReactElement {
  const { t } = useTranslation();
  const metaParts = [
    run.slug,
    run.aspectRatio,
    run.duration,
    run.autoRun ? t("botEnhancements.pipeline.autoRun") : undefined,
  ].filter(Boolean);

  return (
    <View style={styles.runCard} testID={`bot-pipeline-run-${run.slug}`}>
      <View style={styles.runHeader}>
        <Text style={styles.runTitle} numberOfLines={1}>
          {run.title}
        </Text>
        <View style={[styles.statusBadge, getRunBadgeStyle(run.status)]}>
          <Text style={styles.statusBadgeText}>{t(runStatusLabelKey(run.status))}</Text>
        </View>
      </View>
      <Text style={styles.metaText} numberOfLines={1}>
        {metaParts.join(" · ")}
      </Text>
      <View style={styles.stepsRow}>
        <PipelineStepChip
          label={t("botEnhancements.pipeline.stepTopic")}
          status={run.topicStatus}
        />
        <PipelineStepChip
          label={t("botEnhancements.pipeline.stepContent")}
          status={run.contentStatus}
        />
        <PipelineStepChip
          label={t("botEnhancements.pipeline.stepVideo")}
          status={run.videoStatus}
        />
      </View>
      {run.outputPath ? (
        <Text style={styles.outputText} numberOfLines={1}>
          {t("botEnhancements.pipeline.outputLabel", { path: run.outputPath })}
        </Text>
      ) : null}
      {run.error ? <Text style={styles.errorText}>{run.error}</Text> : null}
    </View>
  );
}

function PipelineProjectChip({
  option,
  active,
  disabled,
  onPick,
}: {
  option: PipelineProjectOption;
  active: boolean;
  disabled: boolean;
  onPick: (rootPath: string) => void;
}): ReactElement {
  const handlePress = useCallback(() => onPick(option.rootPath), [onPick, option.rootPath]);
  return (
    <Pill
      label={option.label}
      raised={active}
      disabled={disabled}
      onPress={handlePress}
      testID={`bot-pipeline-project-${option.id}`}
    />
  );
}

export function BotPipelineSection({
  api,
  projects,
  onInstalled,
}: {
  api: NonNullable<ReturnType<typeof useBotApi>>;
  projects: readonly PipelineProjectOption[];
  onInstalled: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toast = useToast();
  const [runs, setRuns] = useState<BotPipelineRun[]>([]);
  const [installedPaths, setInstalledPaths] = useState<string[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>(projects[0]?.rootPath ?? "");
  const [loading, setLoading] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(
    async (extraPath?: string) => {
      setLoading(true);
      setError(null);
      try {
        const result = await api.pipeline.status(extraPath || undefined);
        if (result.error) throw new Error(result.error);
        setRuns(result.runs);
        setInstalledPaths(result.installedWatchPaths);
        if (!extraPath && result.installedWatchPaths[0]) {
          setSelectedPath((current) => current || result.installedWatchPaths[0] || "");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : t("botEnhancements.pipeline.loadError"));
      } finally {
        setLoading(false);
      }
    },
    [api, t],
  );

  useEffect(() => {
    void loadStatus(projects[0]?.rootPath);
  }, [loadStatus, projects]);

  const effectivePath = selectedPath || installedPaths[0] || projects[0]?.rootPath || "";
  const isInstalled = installedPaths.length > 0;

  const handleInstall = useCallback(() => {
    if (!effectivePath) return;
    void (async () => {
      setInstalling(true);
      setError(null);
      try {
        const matchedProject = projects.find((entry) => entry.rootPath === effectivePath);
        const result = await api.pipeline.install({
          watchPath: effectivePath,
          ...(matchedProject ? { projectId: matchedProject.id } : {}),
        });
        if (result.error) throw new Error(result.error);
        toast.show(
          result.addedBotIds.length > 0
            ? t("botEnhancements.pipeline.installAddedBots", { count: result.addedBotIds.length })
            : t("botEnhancements.pipeline.installSuccess"),
          { variant: "success" },
        );
        await loadStatus(effectivePath);
        onInstalled();
      } catch (err) {
        setError(err instanceof Error ? err.message : t("botEnhancements.pipeline.installError"));
      } finally {
        setInstalling(false);
      }
    })();
  }, [api, effectivePath, loadStatus, onInstalled, projects, t, toast]);

  const handleRefresh = useCallback(() => {
    void loadStatus(effectivePath);
  }, [effectivePath, loadStatus]);

  let installLabel = t("botEnhancements.pipeline.install");
  if (installing) {
    installLabel = t("botEnhancements.pipeline.installing");
  } else if (isInstalled) {
    installLabel = t("botEnhancements.pipeline.reinstall");
  }

  let runsContent: ReactElement;
  if (loading && runs.length === 0) {
    runsContent = <ThemedLoadingSpinner size="small" uniProps={mutedIconColorMapping} />;
  } else if (runs.length === 0) {
    runsContent = <Text style={styles.emptyText}>{t("botEnhancements.pipeline.empty")}</Text>;
  } else {
    runsContent = (
      <View style={styles.runsList}>
        {runs.map((run) => (
          <PipelineRunCard key={`${run.watchPath}:${run.slug}`} run={run} />
        ))}
      </View>
    );
  }

  return (
    <SettingsCard testID="bot-pipeline-section">
      <View style={styles.section}>
        <View style={styles.headerRow}>
          <Text style={styles.sectionTitle}>{t("botEnhancements.pipeline.title")}</Text>
          <View style={styles.headerActions}>
            <Button
              variant="ghost"
              size="sm"
              disabled={loading || installing}
              onPress={handleRefresh}
              leftIcon={REFRESH_ICON}
              testID="bot-pipeline-refresh"
            >
              {t("botEnhancements.pipeline.refresh")}
            </Button>
            <Button
              variant={isInstalled ? "outline" : "default"}
              size="sm"
              loading={installing}
              disabled={!effectivePath || loading}
              onPress={handleInstall}
              leftIcon={ZAP_ICON}
              testID="bot-pipeline-install"
            >
              {installLabel}
            </Button>
          </View>
        </View>
        <Text style={styles.description}>{t("botEnhancements.pipeline.description")}</Text>
        {projects.length > 0 ? (
          <View style={styles.chipRow}>
            {projects.map((option) => (
              <PipelineProjectChip
                key={option.id}
                option={option}
                active={effectivePath === option.rootPath}
                disabled={installing}
                onPick={setSelectedPath}
              />
            ))}
          </View>
        ) : (
          <Text style={styles.metaText}>{t("botEnhancements.pipeline.noProjects")}</Text>
        )}
        <Text style={styles.metaText} numberOfLines={2}>
          {isInstalled
            ? t("botEnhancements.pipeline.boundFolders", { paths: installedPaths.join(", ") })
            : t("botEnhancements.pipeline.notConfigured")}
        </Text>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {runsContent}
      </View>
    </SettingsCard>
  );
}

const styles = StyleSheet.create((theme) => ({
  section: { padding: theme.spacing[3], gap: theme.spacing[2] },
  headerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[2],
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: theme.spacing[1.5] },
  sectionTitle: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.semibold,
  },
  description: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[1.5] },
  runsList: { gap: theme.spacing[2], marginTop: theme.spacing[1] },
  runCard: {
    padding: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface0,
    gap: theme.spacing[1.5],
  },
  runHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing[2],
  },
  runTitle: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: theme.spacing[2],
    paddingVertical: 2,
    borderRadius: theme.borderRadius.full,
  },
  badgePending: { backgroundColor: theme.colors.surface2 },
  badgeRunning: { backgroundColor: "rgba(59, 130, 246, 0.16)" },
  badgeDone: { backgroundColor: "rgba(34, 197, 94, 0.16)" },
  badgeError: { backgroundColor: "rgba(239, 68, 68, 0.16)" },
  statusBadgeText: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
  },
  stepsRow: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[1.5] },
  stepChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    paddingVertical: 3,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
  },
  stepPending: { borderColor: theme.colors.border, backgroundColor: theme.colors.surface1 },
  stepRunning: {
    borderColor: "rgba(59, 130, 246, 0.4)",
    backgroundColor: "rgba(59, 130, 246, 0.1)",
  },
  stepDone: { borderColor: "rgba(34, 197, 94, 0.4)", backgroundColor: "rgba(34, 197, 94, 0.1)" },
  stepError: { borderColor: "rgba(239, 68, 68, 0.4)", backgroundColor: "rgba(239, 68, 68, 0.1)" },
  stepText: { color: theme.colors.foreground, fontSize: theme.fontSize.sm },
  metaText: { color: theme.colors.foregroundExtraMuted, fontSize: theme.fontSize.sm },
  outputText: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
  emptyText: { color: theme.colors.foregroundExtraMuted, fontSize: theme.fontSize.sm },
  errorText: { color: theme.colors.statusDanger, fontSize: theme.fontSize.sm },
}));
