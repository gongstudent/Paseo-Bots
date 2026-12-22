import { useCallback, type ReactElement } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import type { PaseoBotActions } from "@getpaseo/client";
import { Button } from "@/components/ui/button";
import { settingsStyles } from "@/styles/settings";
import {
  createMemoryProposalController,
  type MemoryProposalState,
} from "@/agent-profiles/internal/bot-operation-models";
import type { MemoryProposal } from "@/agent-profiles/internal/bot-workshop";
import { useBotOperationModel } from "@/agent-profiles/internal/use-bot-operation-model";

export function BotMemoryProposalCard({
  proposal,
  api,
}: {
  proposal: MemoryProposal;
  api: Pick<PaseoBotActions, "memory">;
}): ReactElement | null {
  const { t } = useTranslation();
  const { model, state } = useBotOperationModel<
    MemoryProposalState,
    ReturnType<typeof createMemoryProposalController>
  >(() => createMemoryProposalController({ proposal, api }));
  const apply = useCallback(() => void model.apply(), [model]);
  if (state.dismissed) return null;
  const pending = state.status === "pending";
  return (
    <View style={settingsStyles.card} testID="bot-memory-proposal-card">
      <View style={styles.body}>
        <Text style={styles.title}>{t("botEnhancements.memory.proposalTitle")}</Text>
        <Text style={styles.summary}>{proposal.summary}</Text>
        {proposal.botName ? <Text style={styles.muted}>{proposal.botName}</Text> : null}
        <View style={styles.comparison}>
          <View style={styles.comparisonColumn}>
            <Text style={styles.muted}>{t("botEnhancements.sop.before")}</Text>
            <Text style={styles.diffText}>{proposal.current || "—"}</Text>
          </View>
          <View style={styles.comparisonColumn}>
            <Text style={styles.muted}>{t("botEnhancements.sop.after")}</Text>
            <Text style={styles.diffText}>{proposal.proposed || "—"}</Text>
          </View>
        </View>
        {state.status === "success" ? (
          <Text style={styles.success}>{t("botEnhancements.memory.proposalApplied")}</Text>
        ) : null}
        {state.errorCode ? (
          <Text style={styles.error}>{t("botEnhancements.memory.proposalError")}</Text>
        ) : null}
        <View style={styles.actions}>
          <Button variant="secondary" disabled={pending} onPress={model.dismiss}>
            {t("botEnhancements.memory.proposalDismiss")}
          </Button>
          <Button
            variant="default"
            loading={pending}
            disabled={state.status === "success"}
            onPress={apply}
            testID="bot-memory-proposal-apply"
          >
            {t("botEnhancements.memory.proposalApply")}
          </Button>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  body: { padding: theme.spacing[4], gap: theme.spacing[3] },
  title: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.medium,
  },
  summary: { color: theme.colors.foreground, fontSize: theme.fontSize.sm },
  muted: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
  comparison: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing[3] },
  comparisonColumn: {
    flex: 1,
    minWidth: 160,
    gap: theme.spacing[1],
    padding: theme.spacing[3],
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface2,
  },
  diffText: { color: theme.colors.foreground, fontSize: theme.fontSize.sm },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: theme.spacing[2] },
  error: { color: theme.colors.statusDanger, fontSize: theme.fontSize.sm },
  success: { color: theme.colors.statusSuccess, fontSize: theme.fontSize.sm },
}));
