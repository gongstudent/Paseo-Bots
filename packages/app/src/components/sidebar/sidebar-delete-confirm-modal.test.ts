import { describe, expect, it, vi } from "vitest";
import type {
  BotSidebarTreeAgentNode,
  BotSidebarTreeProjectNode,
  BotSidebarTreeSubagentNode,
} from "./bot-tree/bot-tree-model";
import {
  collectAgentDeleteTargets,
  collectNoProjectDeleteTargets,
  deleteAgentTargets,
  shouldNavigateAfterAgentDelete,
  shouldNavigateAfterProjectDelete,
} from "./sidebar-delete-confirm-modal";

function makeSubagent(
  overrides: Partial<BotSidebarTreeSubagentNode> &
    Pick<BotSidebarTreeSubagentNode, "id" | "kind" | "serverId">,
): BotSidebarTreeSubagentNode {
  return {
    key: `${overrides.kind}:${overrides.id}`,
    parentAgentId: "agent-main",
    workspaceId: "ws-1",
    title: overrides.id,
    description: null,
    subtitle: null,
    provider: "claude",
    statusBucket: "idle",
    requiresAttention: false,
    createdAt: new Date("2026-12-22T08:00:00.000Z"),
    ...overrides,
  };
}

function makeAgent(
  overrides: Partial<BotSidebarTreeAgentNode> & Pick<BotSidebarTreeAgentNode, "agentId">,
): BotSidebarTreeAgentNode {
  return {
    key: `agent:${overrides.agentId}`,
    serverId: "host-a",
    workspaceId: "ws-1",
    title: overrides.agentId,
    statusBucket: "idle",
    subagents: [],
    ...overrides,
  };
}

describe("sidebar-delete-confirm-modal helpers", () => {
  it("collects nested Paseo subagents before the parent and skips provider subagents", () => {
    const targets = collectAgentDeleteTargets(
      makeAgent({
        agentId: "parent",
        serverId: "host-a",
        subagents: [
          makeSubagent({ id: "paseo-child-1", kind: "paseo", serverId: "host-a" }),
          makeSubagent({ id: "provider-child", kind: "provider", serverId: "host-a" }),
          makeSubagent({ id: "paseo-child-2", kind: "paseo", serverId: "host-b" }),
        ],
      }),
    );

    expect(targets).toEqual([
      { serverId: "host-a", agentId: "paseo-child-1" },
      { serverId: "host-b", agentId: "paseo-child-2" },
      { serverId: "host-a", agentId: "parent" },
    ]);
  });

  it("deduplicates targets across ungrouped sessions", () => {
    const targets = collectNoProjectDeleteTargets([
      makeAgent({
        agentId: "a1",
        subagents: [makeSubagent({ id: "shared", kind: "paseo", serverId: "host-a" })],
      }),
      makeAgent({
        agentId: "a2",
        subagents: [makeSubagent({ id: "shared", kind: "paseo", serverId: "host-a" })],
      }),
    ]);

    expect(targets).toEqual([
      { serverId: "host-a", agentId: "shared" },
      { serverId: "host-a", agentId: "a1" },
      { serverId: "host-a", agentId: "a2" },
    ]);
  });

  it("deletes available targets, calls onDeleted only for successes, and reports failures", async () => {
    const deleteAgentA = vi.fn(async (agentId: string) => {
      if (agentId === "fail-me") throw new Error("boom");
    });
    const onDeleted = vi.fn();

    const result = await deleteAgentTargets({
      targets: [
        { serverId: "host-a", agentId: "ok-1" },
        { serverId: "host-a", agentId: "fail-me" },
        { serverId: "host-missing", agentId: "no-client" },
      ],
      getClient: (serverId) => (serverId === "host-a" ? { deleteAgent: deleteAgentA } : null),
      clientUnavailableMessage: "Daemon unavailable",
      onDeleted,
    });

    expect(result.deletedTargets).toEqual([{ serverId: "host-a", agentId: "ok-1" }]);
    expect(result.failedTargets).toEqual([
      { serverId: "host-a", agentId: "fail-me" },
      { serverId: "host-missing", agentId: "no-client" },
    ]);
    expect(result.lastError).toBe("Daemon unavailable");
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(onDeleted).toHaveBeenCalledWith({ serverId: "host-a", agentId: "ok-1" });
  });

  it("navigates away only when deleting the focused active agent", () => {
    expect(
      shouldNavigateAfterAgentDelete({
        activeSelection: { serverId: "host-a", workspaceId: "ws-1" },
        focusedAgentId: "agent-1",
        deletedTargets: [{ serverId: "host-a", agentId: "agent-1" }],
      }),
    ).toBe(true);

    expect(
      shouldNavigateAfterAgentDelete({
        activeSelection: { serverId: "host-a", workspaceId: "ws-1" },
        focusedAgentId: "agent-2",
        deletedTargets: [{ serverId: "host-a", agentId: "agent-1" }],
      }),
    ).toBe(false);

    expect(
      shouldNavigateAfterAgentDelete({
        activeSelection: { serverId: "host-b", workspaceId: "ws-1" },
        focusedAgentId: "agent-1",
        deletedTargets: [{ serverId: "host-a", agentId: "agent-1" }],
      }),
    ).toBe(false);
  });

  it("navigates away when the active workspace belongs to the removed project", () => {
    const projectNode: BotSidebarTreeProjectNode = {
      key: "repo",
      kind: "project",
      projectId: "repo",
      projectViewKey: "repo",
      name: "Paseo",
      project: {
        viewKey: "repo",
        projectName: "Paseo",
        projectKind: "git",
        iconWorkingDir: "/repo",
        hosts: [
          {
            serverId: "host-a",
            projectId: "repo",
            iconWorkingDir: "/repo",
            worktreeSupport: "supported",
          },
        ],
        workspaces: [
          {
            workspaceKey: "host-a:ws-1",
            serverId: "host-a",
            workspaceId: "ws-1",
            projectViewKey: "repo",
            projectName: "Paseo",
            projectKind: "git",
            workspaceKind: "worktree",
            name: "ws-1",
          },
        ],
      },
      agents: [],
      sessionCount: 0,
      statusBucket: "idle",
    };

    expect(
      shouldNavigateAfterProjectDelete({
        activeSelection: { serverId: "host-a", workspaceId: "ws-1" },
        project: projectNode,
      }),
    ).toBe(true);

    expect(
      shouldNavigateAfterProjectDelete({
        activeSelection: { serverId: "host-a", workspaceId: "ws-other" },
        project: projectNode,
      }),
    ).toBe(false);
  });
});
