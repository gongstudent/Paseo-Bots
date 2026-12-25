import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";
import { createValidatedPersistStorage } from "@/storage/validated-persist-storage";

const BOT_TREE_SNAPSHOT_STORAGE_KEY = "bot-tree-snapshots";
const BOT_TREE_SNAPSHOT_STORE_VERSION = 1;

const snapshotMapSchema = z.record(z.string(), z.array(z.string()));
const persistedSnapshotStateSchema = z.object({
  hiddenAgentKeysByBot: snapshotMapSchema.default({}),
  hiddenProjectKeysByBot: snapshotMapSchema.default({}),
});

export interface BotTreeSnapshotState {
  hiddenAgentKeysByBot: Record<string, string[]>;
  hiddenProjectKeysByBot: Record<string, string[]>;
  hideAgentSnapshot: (botId: string, agentKey: string) => void;
  hideProjectSnapshot: (botId: string, projectKey: string) => void;
  restoreBotSnapshots: (botId: string) => void;
}

function addEntry(
  map: Record<string, string[]>,
  botId: string,
  value: string,
): Record<string, string[]> {
  const existing = map[botId] ?? [];
  if (existing.includes(value)) return map;
  return { ...map, [botId]: [...existing, value] };
}

function omitBot(map: Record<string, string[]>, botId: string): Record<string, string[]> {
  if (!(botId in map)) return map;
  const next = { ...map };
  delete next[botId];
  return next;
}

export const useBotTreeSnapshotStore = create<BotTreeSnapshotState>()(
  persist(
    (set) => ({
      hiddenAgentKeysByBot: {},
      hiddenProjectKeysByBot: {},
      hideAgentSnapshot: (botId, agentKey) =>
        set((state) => {
          const next = addEntry(state.hiddenAgentKeysByBot, botId, agentKey);
          return next === state.hiddenAgentKeysByBot ? state : { hiddenAgentKeysByBot: next };
        }),
      hideProjectSnapshot: (botId, projectKey) =>
        set((state) => {
          const next = addEntry(state.hiddenProjectKeysByBot, botId, projectKey);
          return next === state.hiddenProjectKeysByBot ? state : { hiddenProjectKeysByBot: next };
        }),
      restoreBotSnapshots: (botId) =>
        set((state) => {
          const nextAgents = omitBot(state.hiddenAgentKeysByBot, botId);
          const nextProjects = omitBot(state.hiddenProjectKeysByBot, botId);
          if (
            nextAgents === state.hiddenAgentKeysByBot &&
            nextProjects === state.hiddenProjectKeysByBot
          ) {
            return state;
          }
          return {
            hiddenAgentKeysByBot: nextAgents,
            hiddenProjectKeysByBot: nextProjects,
          };
        }),
    }),
    {
      name: BOT_TREE_SNAPSHOT_STORAGE_KEY,
      version: BOT_TREE_SNAPSHOT_STORE_VERSION,
      storage: createValidatedPersistStorage(AsyncStorage, persistedSnapshotStateSchema),
      partialize: (state) => ({
        hiddenAgentKeysByBot: state.hiddenAgentKeysByBot,
        hiddenProjectKeysByBot: state.hiddenProjectKeysByBot,
      }),
    },
  ),
);

export function resetBotTreeSnapshotStore(): void {
  useBotTreeSnapshotStore.setState({
    hiddenAgentKeysByBot: {},
    hiddenProjectKeysByBot: {},
  });
}
