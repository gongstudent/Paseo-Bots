import { useCallback, useState } from "react";
import { router } from "expo-router";
import { type AgentProfile } from "@/agent-profiles";
import type { UseAgentProfilesResult } from "@/agent-profiles/internal/use-agent-profiles";
import { BotHandoffModal } from "@/agent-profiles/settings/bot-handoff-modal";
import { BotImportModal } from "@/agent-profiles/settings/bot-import-modal";
import { BotMemoryModal } from "@/agent-profiles/settings/bot-memory-modal";
import { BotTriggersModal } from "@/agent-profiles/settings/bot-triggers-modal";
import { BreezeblueVoiceGalleryModal } from "@/components/breezeblue-voice-gallery-modal";
import { SidebarDeleteConfirmModal } from "./sidebar-delete-confirm-modal";
import { useSessionStore } from "@/stores/session-store";
import { buildSchedulesRoute } from "@/utils/host-routes";
import type { BotSidebarAction } from "./bot-tree/bot-sidebar-tree";

const EMPTY_BOTS: readonly AgentProfile[] = [];

interface SidebarBotActionsInput {
  closeSidebar: () => void;
  mutateProfiles: UseAgentProfilesResult["mutateProfiles"];
  profiles: AgentProfile[] | null;
  serverId: string | null;
}

function SidebarBotActionModal({
  botAction,
  bots,
  handoffSourceBotId,
  onClose,
  onDeleted,
  onSchedule,
  serverId,
}: {
  botAction: BotSidebarAction | null;
  bots: readonly AgentProfile[];
  handoffSourceBotId: unknown;
  onClose: () => void;
  onDeleted: () => void;
  onSchedule: (bot: AgentProfile) => void;
  serverId: string | null;
}) {
  if (!botAction) return null;
  switch (botAction.type) {
    case "memory":
      return (
        <BotMemoryModal
          serverId={serverId ?? ""}
          visible
          botId={botAction.bot.id}
          botName={botAction.bot.name}
          projectId={botAction.projectId}
          projectName={botAction.projectName}
          onClose={onClose}
        />
      );
    case "triggers":
      return (
        <BotTriggersModal
          serverId={serverId ?? ""}
          visible
          bot={botAction.bot}
          onClose={onClose}
          onSchedule={onSchedule}
        />
      );
    case "voices":
      return <BreezeblueVoiceGalleryModal serverId={serverId ?? ""} visible onClose={onClose} />;
    case "handoff":
      return (
        <BotHandoffModal
          serverId={botAction.source.serverId || serverId || ""}
          visible
          sourceAgentId={botAction.source.agentId}
          sourceWorkspaceId={botAction.source.workspaceId}
          sourceBotId={typeof handoffSourceBotId === "string" ? handoffSourceBotId : undefined}
          bots={bots}
          onClose={onClose}
        />
      );
    case "delete-agent":
    case "delete-project":
      return (
        <SidebarDeleteConfirmModal
          target={botAction}
          fallbackServerId={serverId}
          onClose={onClose}
          onDeleted={onDeleted}
        />
      );
  }
}

export function useSidebarBotActions(input: SidebarBotActionsInput) {
  const { closeSidebar, mutateProfiles, serverId } = input;
  const [importOpen, setImportOpen] = useState(false);
  const [botAction, setBotAction] = useState<BotSidebarAction | null>(null);
  const openImport = useCallback(() => setImportOpen(true), []);
  const closeImport = useCallback(() => setImportOpen(false), []);
  const closeBotAction = useCallback(() => setBotAction(null), []);
  const handoffSource = botAction?.type === "handoff" ? botAction.source : null;
  const handoffSourceBotId = useSessionStore((state) =>
    handoffSource
      ? state.sessions[handoffSource.serverId]?.agents.get(handoffSource.agentId)?.metadata
          ?.agentProfileId
      : undefined,
  );

  const importBot = useCallback(
    async (bot: AgentProfile) => {
      await mutateProfiles((current) => [...current.filter((entry) => entry.id !== bot.id), bot]);
    },
    [mutateProfiles],
  );
  const scheduleBot = useCallback(
    (bot: AgentProfile) => {
      closeBotAction();
      closeSidebar();
      router.push(buildSchedulesRoute({ serverId: serverId ?? undefined, botId: bot.id }));
    },
    [closeBotAction, closeSidebar, serverId],
  );
  const existingBots = input.profiles ?? EMPTY_BOTS;

  const modals = (
    <>
      <BotImportModal
        visible={importOpen}
        existingBots={existingBots}
        onClose={closeImport}
        onImport={importBot}
      />
      <SidebarBotActionModal
        botAction={botAction}
        bots={existingBots}
        handoffSourceBotId={handoffSourceBotId}
        onClose={closeBotAction}
        onDeleted={closeSidebar}
        onSchedule={scheduleBot}
        serverId={serverId}
      />
    </>
  );

  return {
    existingBots,
    modals,
    onBotAction: setBotAction,
    openImport,
  };
}
