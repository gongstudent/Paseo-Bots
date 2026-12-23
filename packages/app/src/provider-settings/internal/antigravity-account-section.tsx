import { useCallback, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import Copy from "lucide-react-native/icons/copy";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import { SettingsCard, SettingsSection } from "@/components/settings";
import { Button } from "@/components/ui/button";
import { useToast } from "@/contexts/toast-context";
import { UsageCard } from "@/usage/card";
import { useUsageDisplay } from "@/usage/display";
import { useHostUsage } from "@/usage/queries";
import { useUsageSetting } from "@/usage/setting";
import type { UsageReportEntry } from "@/usage/types";
import { copyToClipboard } from "@/utils/copy-to-clipboard";

const ANTIGRAVITY_SOURCE_ID = "antigravity";
const SWITCH_COMMAND = "agy";

export function selectAntigravityUsageReports(
  reports: readonly UsageReportEntry[],
): UsageReportEntry[] {
  return reports.filter((entry) => entry.sourceId === ANTIGRAVITY_SOURCE_ID);
}

/**
 * Quota and official account-switching guidance for Antigravity (`agy`).
 *
 * Uses the existing read-only `agy -p /usage` usage pipeline and directs users through
 * official `/logout` + `agy` sign-in instead of touching or swapping OAuth tokens.
 */
export function AntigravityAccountSection({ serverId }: { serverId: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const setting = useUsageSetting(serverId);
  const { view, refresh } = useHostUsage(serverId);
  const [copying, setCopying] = useState(false);

  const antigravityReports = useMemo(
    () => (view.kind === "ready" ? selectAntigravityUsageReports(view.reports) : []),
    [view],
  );
  const { display } = useUsageDisplay(antigravityReports);

  const handleCopyCommand = useCallback(() => {
    if (copying) return;
    setCopying(true);
    void (async () => {
      try {
        await copyToClipboard(SWITCH_COMMAND);
        toast.show(t("settings.providers.antigravityAccount.copied"), { variant: "success" });
      } catch {
        toast.error(t("settings.providers.antigravityAccount.copyFailed"));
      } finally {
        setCopying(false);
      }
    })();
  }, [copying, t, toast]);

  const trailing = useMemo(
    () =>
      view.kind === "ready" ? (
        <Button
          variant="ghost"
          size="sm"
          leftIcon={RotateCw}
          onPress={refresh}
          loading={view.isRefreshing}
          testID="antigravity-usage-refresh"
        >
          {t("settings.providers.antigravityAccount.refresh")}
        </Button>
      ) : null,
    [refresh, t, view],
  );

  return (
    <SettingsSection
      title={t("settings.providers.antigravityAccount.title")}
      trailing={trailing}
      testID="antigravity-account-section"
    >
      <View style={styles.stack}>
        <QuotaBlock
          serverId={serverId}
          view={view}
          reports={antigravityReports}
          display={display}
          setting={setting}
          onRefresh={refresh}
        />
        <SettingsCard testID="antigravity-switch-guide-card">
          <View style={styles.guideBody}>
            <Text style={styles.guideTitle}>
              {t("settings.providers.antigravityAccount.switchTitle")}
            </Text>
            <Text style={styles.guideText}>
              {t("settings.providers.antigravityAccount.switchSummary")}
            </Text>
            <View style={styles.stepList}>
              <Text style={styles.stepText}>
                {t("settings.providers.antigravityAccount.step1")}
              </Text>
              <Text style={styles.stepText}>
                {t("settings.providers.antigravityAccount.step2")}
              </Text>
              <Text style={styles.stepText}>
                {t("settings.providers.antigravityAccount.step3")}
              </Text>
            </View>
            <View style={styles.noteBox}>
              <Text style={styles.noteText}>
                {t("settings.providers.antigravityAccount.overageTip")}
              </Text>
            </View>
            <View style={styles.actions}>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={Copy}
                onPress={handleCopyCommand}
                disabled={copying}
                testID="antigravity-copy-command"
              >
                {t("settings.providers.antigravityAccount.copyCommand")}
              </Button>
            </View>
          </View>
        </SettingsCard>
      </View>
    </SettingsSection>
  );
}

function QuotaBlock({
  serverId,
  view,
  reports,
  display,
  setting,
  onRefresh,
}: {
  serverId: string;
  view: ReturnType<typeof useHostUsage>["view"];
  reports: readonly UsageReportEntry[];
  display: ReturnType<typeof useUsageDisplay>["display"];
  setting: ReturnType<typeof useUsageSetting>;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();

  if (view.kind === "off") {
    return (
      <SettingsCard>
        <View style={styles.stateBody}>
          <Text style={styles.guideText}>{view.message}</Text>
          {setting.error ? <Text style={styles.errorText}>{setting.error.message}</Text> : null}
          <View style={styles.actions}>
            <Button size="sm" onPress={setting.turnOn} testID="antigravity-usage-enable">
              {t("providerUsage.turnOn")}
            </Button>
          </View>
        </View>
      </SettingsCard>
    );
  }

  if (view.kind === "unavailable" || view.kind === "loading") {
    return (
      <SettingsCard>
        <View style={styles.stateBody}>
          <Text style={styles.mutedText}>
            {view.kind === "loading" ? t("providerUsage.loading") : view.message}
          </Text>
        </View>
      </SettingsCard>
    );
  }

  if (view.kind === "error") {
    return (
      <SettingsCard>
        <View style={styles.stateBody}>
          <Text style={styles.errorText}>{view.message}</Text>
          <View style={styles.actions}>
            <Button variant="outline" size="sm" onPress={onRefresh}>
              {t("providerUsage.retry")}
            </Button>
          </View>
        </View>
      </SettingsCard>
    );
  }

  if (reports.length === 0) {
    return (
      <SettingsCard>
        <View style={styles.stateBody}>
          <Text style={styles.mutedText}>
            {t("settings.providers.antigravityAccount.noReport")}
          </Text>
        </View>
      </SettingsCard>
    );
  }

  return (
    <View style={styles.cards}>
      {reports.map((entry) => (
        <UsageCard
          key={entry.id}
          serverId={serverId}
          entry={entry}
          display={display}
          pinnable={false}
          refreshable
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  stack: { gap: theme.spacing[3] },
  cards: { gap: theme.spacing[2] },
  stateBody: { padding: theme.spacing[4], gap: theme.spacing[3] },
  guideBody: { padding: theme.spacing[4], gap: theme.spacing[3] },
  guideTitle: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
  },
  guideText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  stepList: { gap: theme.spacing[1] },
  stepText: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  noteBox: {
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface2,
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
  },
  noteText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
  },
  mutedText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  errorText: {
    color: theme.colors.statusDanger,
    fontSize: theme.fontSize.sm,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
}));
