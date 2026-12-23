import { describe, expect, it } from "vitest";
import type { UsageReportEntry } from "@/usage/types";
import { selectAntigravityUsageReports } from "./antigravity-account-section";

function makeReport(
  overrides: Partial<UsageReportEntry> & Pick<UsageReportEntry, "id" | "sourceId">,
): UsageReportEntry {
  return {
    account: {},
    fetchedAt: "2026-12-23T08:00:00.000Z",
    sourceLabel: overrides.sourceId,
    report: { status: "available", windows: [] },
    ...overrides,
  };
}

describe("selectAntigravityUsageReports", () => {
  it("keeps only antigravity usage reports", () => {
    const reports = [
      makeReport({ id: "r1", sourceId: "claude" }),
      makeReport({ id: "r2", sourceId: "antigravity", sourceLabel: "Antigravity" }),
      makeReport({ id: "r3", sourceId: "codex" }),
    ];

    expect(selectAntigravityUsageReports(reports).map((entry) => entry.id)).toEqual(["r2"]);
  });
});
