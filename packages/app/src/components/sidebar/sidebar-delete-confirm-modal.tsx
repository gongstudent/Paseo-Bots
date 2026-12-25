import { useCallback, useMemo, useRef, useState, type ReactElement } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import type { AgentProfile } from "@getpaseo/protocol/agent-profile";
import { AdaptiveModalSheet } from "@/components/adaptive-modal-sheet";
import { Button } from "@/components/ui/button";
import { useToast } from "@/contexts/toast-context";
import { BotModalBody, useBotSheetHeader } from "@/agent-profiles/settings/bot-modal-chrome";
import { allAgentHistoryQueryRootKey } from "@/hooks/agent-history-query-key";
import { removeAgentFromCachedLists } from "@/hooks/use-archive-agent";
import {
  getCurrentProjectRemoveReadiness,
  removeProjectFromHosts,
} from "@/projects/project-remove";
import { getHostRuntimeStore } from "@/runtime/host-runtime";
import { deriveWorkspacePaneState } from "@/screens/workspace/workspace-pane-state";
import {
  useActiveWorkspaceSelection,
  type ActiveWorkspaceSelection,
} from "@/stores/navigation-active-workspace-store";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildNewWorkspaceRoute } from "@/utils/host-routes";
import { getCurrentProjectRemoveImpact } from "@/workspace/archive-impact";
import { useBotTreeSnapshotStore } from "./bot-tree/bot-tree-snapshot-store";
import type { BotSidebarTreeAgentNode, BotSidebarTreeProjectNode } from "./bot-tree/bot-tree-model";

export type SidebarDeleteTarget =
  | { type: "delete-agent"; bot: AgentProfile; agent: BotSidebarTreeAgentNode }
  | { type: "delete-project"; bot: AgentProfile; project: BotSidebarTreeProjectNode };

export interface DeleteAgentClient {
  deleteAgent: (agentId: string) => Promise<unknown>;
}

export interface AgentDeleteBatchTarget {
  serverId: string;
  agentId: string;
}

export interface DeleteAgentBatchResult {
  deletedTargets: AgentDeleteBatchTarget[];
  failedTargets: AgentDeleteBatchTarget[];
  lastError: string | null;
}

export function collectAgentDeleteTargets(
  agent: Pick<BotSidebarTreeAgentNode, "serverId" | "agentId" | "subagents">,
): AgentDeleteBatchTarget[] {
  const targets: AgentDeleteBatchTarget[] = [];
  const seen = new Set<string>();
  // Delete nested Paseo subagents first so removing a parent does not leave orphaned rows.
  for (const subagent of agent.subagents) {
    if (subagent.kind !== "paseo") continue;
    const key = `${subagent.serverId}:${subagent.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    targets.push({ serverId: subagent.serverId, agentId: subagent.id });
  }
  const parentKey = `${agent.serverId}:${agent.agentId}`;
  if (!seen.has(parentKey)) {
    targets.push({ serverId: agent.serverId, agentId: agent.agentId });
  }
  return targets;
}

export function collectNoProjectDeleteTargets(
  agents: readonly Pick<BotSidebarTreeAgentNode, "serverId" | "agentId" | "subagents">[],
): AgentDeleteBatchTarget[] {
  const targets: AgentDeleteBatchTarget[] = [];
  const seen = new Set<string>();
  for (const agent of agents) {
    for (const target of collectAgentDeleteTargets(agent)) {
      const key = `${target.serverId}:${target.agentId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      targets.push(target);
    }
  }
  return targets;
}

export async function deleteAgentTargets(input: {
  targets: readonly AgentDeleteBatchTarget[];
  getClient: (serverId: string) => DeleteAgentClient | null;
  clientUnavailableMessage: string;
  onDeleted?: (target: AgentDeleteBatchTarget) => void;
}): Promise<DeleteAgentBatchResult> {
  const deletedTargets: AgentDeleteBatchTarget[] = [];
  const failedTargets: AgentDeleteBatchTarget[] = [];
  let lastError: string | null = null;

  const results = await Promise.allSettled(
    input.targets.map(async (target) => {
      const client = input.getClient(target.serverId);
      if (!client) {
        throw new Error(input.clientUnavailableMessage);
      }
      await client.deleteAgent(target.agentId);
      return target;
    }),
  );

  for (const [index, result] of results.entries()) {
    const target = input.targets[index];
    if (!target) continue;
    if (result.status === "fulfilled") {
      deletedTargets.push(target);
      input.onDeleted?.(target);
      continue;
    }
    failedTargets.push(target);
    lastError = result.reason instanceof Error ? result.reason.message : String(result.reason);
  }

  return { deletedTargets, failedTargets, lastError };
}

export function shouldNavigateAfterAgentDelete(input: {
  activeSelection: ActiveWorkspaceSelection | null;
  focusedAgentId: string | null;
  deletedTargets: readonly AgentDeleteBatchTarget[];
}): boolean {
  const { activeSelection, focusedAgentId, deletedTargets } = input;
  if (!activeSelection || !focusedAgentId) return false;
  return deletedTargets.some(
    (target) => target.serverId === activeSelection.serverId && target.agentId === focusedAgentId,
  );
}

export function shouldNavigateAfterProjectDelete(input: {
  activeSelection: ActiveWorkspaceSelection | null;
  project: BotSidebarTreeProjectNode;
}): boolean {
  const { activeSelection, project } = input;
  if (!activeSelection || !project.project) return false;
  return project.project.workspaces.some(
    (workspace) =>
      workspace.serverId === activeSelection.serverId &&
      workspace.workspaceId === activeSelection.workspaceId,
  );
}

export function SidebarDeleteConfirmModal({
  target,
  fallbackServerId,
  onClose,
  onDeleted,
}: {
  target: SidebarDeleteTarget;
  fallbackServerId: string | null;
  onClose: () => void;
  onDeleted?: () => void;
}): ReactElement {
  const targetKey =
    target.type === "delete-agent"
      ? `agent:${target.bot.id}:${target.agent.serverId}:${target.agent.agentId}`
      : `project:${target.bot.id}:${target.project.key}`;
  return (
    <SidebarDeleteConfirmContent
      key={targetKey}
      target={target}
      fallbackServerId={fallbackServerId}
      onClose={onClose}
      onDeleted={onDeleted}
    />
  );
}

const noop = () => undefined;

function resolveDeleteModalMeta(
  target: SidebarDeleteTarget,
  isRealProject: boolean,
  t: (key: string, options?: Record<string, unknown>) => string,
): { title: string; subtitle: string } {
  if (target.type === "delete-agent") {
    return {
      title: target.agent.isCrossBotSnapshot
        ? t("sidebar.view.bots.removeSnapshotTitle")
        : t("sidebar.view.bots.deleteSessionTitle"),
      subtitle: `${target.bot.name} · ${target.agent.title || t("sidebar.view.bots.agent")}`,
    };
  }
  if (isRealProject) {
    return {
      title: t("sidebar.view.bots.removeProjectSnapshotTitle"),
      subtitle: `${target.bot.name} · ${target.project.name}`,
    };
  }
  return {
    title: t("sidebar.view.bots.removeProjectSnapshotTitle"),
    subtitle: `${target.bot.name} · ${t("sidebar.view.bots.noProjectGroup")}`,
  };
}

function DeleteConfirmBody({
  target,
  isRealProject,
  projectImpact,
}: {
  target: SidebarDeleteTarget;
  isRealProject: boolean;
  projectImpact: ReturnType<typeof getCurrentProjectRemoveImpact> | null;
}): ReactElement {
  const { t } = useTranslation();

  if (target.type === "delete-agent") {
    return (
      <View style={styles.copyGroup}>
        <Text style={styles.message}>
          {t("sidebar.view.bots.removeSnapshotMessage", {
            title: target.agent.title || t("sidebar.view.bots.agent"),
            botName: target.bot.name,
          })}
        </Text>
        <Text style={styles.note}>{t("sidebar.view.bots.removeSnapshotNote")}</Text>
        {!target.agent.isCrossBotSnapshot && target.agent.subagents.length > 0 ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              {t("sidebar.view.bots.deleteSessionSubagentsWarning", {
                count: target.agent.subagents.length,
              })}
            </Text>
          </View>
        ) : null}
        <Text style={styles.note}>{t("sidebar.view.bots.localFilesUntouched")}</Text>
      </View>
    );
  }

  if (isRealProject && projectImpact) {
    return (
      <View style={styles.copyGroup}>
        <Text style={styles.message}>
          {t("sidebar.view.bots.removeProjectSnapshotMessage", {
            projectName: target.project.name,
            botName: target.bot.name,
          })}
        </Text>
        <Text style={styles.note}>{t("sidebar.view.bots.removeProjectSnapshotNote")}</Text>
        {projectImpact.runningAgentCount > 0 ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              {t("sidebar.project.confirmations.runningAgentCount", {
                count: projectImpact.runningAgentCount,
              })}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.copyGroup}>
      <Text style={styles.message}>
        {t("sidebar.view.bots.removeProjectSnapshotMessage", {
          projectName: t("sidebar.view.bots.noProjectGroup"),
          botName: target.bot.name,
        })}
      </Text>
      <Text style={styles.note}>{t("sidebar.view.bots.localFilesUntouched")}</Text>
    </View>
  );
}

function resolveProjectRemoveError(
  outcomeKind: "needs_host_update" | "host_disconnected" | "failed",
  t: (key: string) => string,
): string {
  if (outcomeKind === "needs_host_update") {
    return t("sidebar.project.toasts.updateHostToRemove");
  }
  if (outcomeKind === "host_disconnected") {
    return t("sidebar.project.toasts.hostDisconnected");
  }
  return t("sidebar.project.toasts.removeFailed");
}

function SidebarDeleteConfirmContent({
  target,
  fallbackServerId,
  onClose,
  onDeleted,
}: {
  target: SidebarDeleteTarget;
  fallbackServerId: string | null;
  onClose: () => void;
  onDeleted?: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const activeSelection = useActiveWorkspaceSelection();
  const focusedAgentId = useWorkspaceLayoutStore((state) => {
    if (!activeSelection) return null;
    const workspaceKey = `${activeSelection.serverId}:${activeSelection.workspaceId}`;
    const layout = state.layoutByWorkspace[workspaceKey];
    if (!layout) return null;
    const activeTarget = deriveWorkspacePaneState({
      layout,
      tabs: state.getWorkspaceTabs(workspaceKey),
    }).activeTab?.descriptor.target;
    return activeTarget?.kind === "agent" ? activeTarget.agentId : null;
  });

  const [pending, setPending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const deletedKeysRef = useRef<Set<string>>(new Set());

  const projectEntry = target.type === "delete-project" ? target.project.project : null;
  const projectImpact = useMemo(
    () => (projectEntry ? getCurrentProjectRemoveImpact(projectEntry.hosts) : null),
    [projectEntry],
  );

  const isRealProject = target.type === "delete-project" && projectEntry !== null;
  const isNoProject = target.type === "delete-project" && projectEntry === null;

  const { title, subtitle } = resolveDeleteModalMeta(target, isRealProject, t);
  const header = useBotSheetHeader(title, subtitle);

  const invalidateAgentCaches = useCallback(
    (serverIds: Iterable<string>) => {
      for (const serverId of serverIds) {
        void queryClient.invalidateQueries({ queryKey: ["sidebarAgentsList", serverId] });
        void queryClient.invalidateQueries({ queryKey: ["allAgents", serverId] });
      }
      void queryClient.invalidateQueries({ queryKey: allAgentHistoryQueryRootKey() });
    },
    [queryClient],
  );

  const removeLocalAgent = useCallback(
    (deleted: AgentDeleteBatchTarget) => {
      removeAgentFromCachedLists(queryClient, {
        serverId: deleted.serverId,
        agentId: deleted.agentId,
      });
      try {
        getHostRuntimeStore().restoreAgentSnapshot(deleted.serverId, deleted.agentId, undefined);
      } catch {
        // Host may have disconnected after the RPC succeeded.
      }
    },
    [queryClient],
  );

  const navigateAway = useCallback(
    (serverId: string | null) => {
      onDeleted?.();
      router.replace(buildNewWorkspaceRoute({ serverId: serverId ?? undefined }));
    },
    [onDeleted],
  );

  const runAgentDelete = useCallback(async (): Promise<string | null> => {
    const allTargets =
      target.type === "delete-agent"
        ? collectAgentDeleteTargets(target.agent)
        : collectNoProjectDeleteTargets(
            target.type === "delete-project" ? target.project.agents : [],
          );
    const remainingTargets = allTargets.filter(
      (entry) => !deletedKeysRef.current.has(`${entry.serverId}:${entry.agentId}`),
    );
    const result = await deleteAgentTargets({
      targets: remainingTargets,
      getClient: (serverId) => getHostRuntimeStore().getClient(serverId),
      clientUnavailableMessage: t("common.errors.daemonClientUnavailable"),
      onDeleted: (deleted) => {
        deletedKeysRef.current.add(`${deleted.serverId}:${deleted.agentId}`);
        removeLocalAgent(deleted);
      },
    });
    if (result.deletedTargets.length > 0) {
      invalidateAgentCaches(new Set(result.deletedTargets.map((entry) => entry.serverId)));
    }
    if (
      shouldNavigateAfterAgentDelete({
        activeSelection,
        focusedAgentId,
        deletedTargets: result.deletedTargets,
      })
    ) {
      navigateAway(activeSelection?.serverId ?? fallbackServerId);
    }
    if (result.failedTargets.length === 0) return null;
    if (target.type === "delete-agent" && result.deletedTargets.length === 0) {
      return result.lastError ?? t("sidebar.view.bots.deleteSessionFailed");
    }
    return t("sidebar.view.bots.deleteSessionsPartialFailed", {
      failed: result.failedTargets.length,
      total: remainingTargets.length,
    });
  }, [
    activeSelection,
    fallbackServerId,
    focusedAgentId,
    invalidateAgentCaches,
    navigateAway,
    removeLocalAgent,
    t,
    target,
  ]);

  const runProjectDelete = useCallback(async (): Promise<string | null> => {
    if (!projectEntry || target.type !== "delete-project") return null;
    const readiness = getCurrentProjectRemoveReadiness({ hosts: projectEntry.hosts });
    if (readiness.kind === "needs_host_update") {
      return resolveProjectRemoveError("needs_host_update", t);
    }
    const outcome = await removeProjectFromHosts({
      targets: readiness.targets,
      getClient: (serverId) => getHostRuntimeStore().getClient(serverId),
    });
    if (outcome.kind !== "removed") {
      return resolveProjectRemoveError(outcome.kind, t);
    }
    if (shouldNavigateAfterProjectDelete({ activeSelection, project: target.project })) {
      navigateAway(activeSelection?.serverId ?? fallbackServerId);
    }
    return null;
  }, [activeSelection, fallbackServerId, navigateAway, projectEntry, t, target]);

  const isCrossBotSnapshot =
    target.type === "delete-agent" && target.agent.isCrossBotSnapshot === true;

  const handleRemoveSnapshot = useCallback(() => {
    const store = useBotTreeSnapshotStore.getState();
    if (target.type === "delete-agent") {
      store.hideAgentSnapshot(target.bot.id, target.agent.key);
    } else {
      store.hideProjectSnapshot(target.bot.id, target.project.key);
    }
    toast.show(t("sidebar.view.bots.removeSnapshotSuccess"), { variant: "success" });
    onClose();
  }, [onClose, t, target, toast]);

  const handleConfirm = useCallback(async () => {
    if (pending) return;
    setPending(true);
    setErrorMessage(null);

    try {
      const error =
        target.type === "delete-agent" || isNoProject
          ? await runAgentDelete()
          : await runProjectDelete();
      if (error) {
        setErrorMessage(error);
        return;
      }
      const successKey =
        target.type === "delete-agent"
          ? "sidebar.view.bots.deleteSessionSuccess"
          : "sidebar.view.bots.deleteWorkspaceSuccess";
      toast.show(t(successKey), { variant: "success" });
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : t("sidebar.view.bots.deleteSessionFailed"),
      );
    } finally {
      setPending(false);
    }
  }, [isNoProject, onClose, pending, runAgentDelete, runProjectDelete, t, target.type, toast]);

  const handleConfirmPress = useCallback(() => {
    void handleConfirm();
  }, [handleConfirm]);

  const footer = useMemo(
    () => (
      <View style={styles.footer}>
        <Button
          variant="secondary"
          onPress={onClose}
          disabled={pending}
          testID="sidebar-delete-cancel"
        >
          {t("common.actions.cancel")}
        </Button>
        {!isCrossBotSnapshot ? (
          <Button
            variant="destructive"
            loading={pending}
            disabled={pending}
            onPress={handleConfirmPress}
            testID="sidebar-delete-permanent"
          >
            {t("sidebar.view.bots.permanentDelete")}
          </Button>
        ) : null}
        <Button
          variant="default"
          disabled={pending}
          onPress={handleRemoveSnapshot}
          testID="sidebar-delete-confirm"
        >
          {t("sidebar.view.bots.removeSnapshotConfirm")}
        </Button>
      </View>
    ),
    [handleConfirmPress, handleRemoveSnapshot, isCrossBotSnapshot, onClose, pending, t],
  );

  return (
    <AdaptiveModalSheet
      visible
      header={header}
      onClose={pending ? noop : onClose}
      footer={footer}
      desktopMaxWidth={440}
      testID="sidebar-delete-confirm-modal"
    >
      <BotModalBody>
        <DeleteConfirmBody
          target={target}
          isRealProject={isRealProject}
          projectImpact={projectImpact}
        />
        {errorMessage ? (
          <Text style={styles.error} testID="sidebar-delete-error">
            {errorMessage}
          </Text>
        ) : null}
      </BotModalBody>
    </AdaptiveModalSheet>
  );
}

const styles = StyleSheet.create((theme) => ({
  footer: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: theme.spacing[2],
  },
  copyGroup: {
    gap: theme.spacing[3],
  },
  message: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  note: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    lineHeight: 19,
  },
  warningBox: {
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.statusWarning,
    backgroundColor: theme.colors.surface2,
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
  },
  warningText: {
    color: theme.colors.statusWarning,
    fontSize: theme.fontSize.sm,
    lineHeight: 19,
  },
  error: {
    color: theme.colors.statusDanger,
    fontSize: theme.fontSize.sm,
    lineHeight: 19,
  },
}));
