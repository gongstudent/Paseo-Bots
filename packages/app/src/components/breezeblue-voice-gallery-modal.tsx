import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { ScrollView, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import Check from "lucide-react-native/icons/check";
import Copy from "lucide-react-native/icons/copy";
import Play from "lucide-react-native/icons/play";
import Search from "lucide-react-native/icons/search";
import Square from "lucide-react-native/icons/square";
import Volume2 from "lucide-react-native/icons/volume-2";
import type { VideoBreezeblueVoiceSummary } from "@getpaseo/protocol/messages";
import { AdaptiveModalSheet } from "@/components/adaptive-modal-sheet";
import { Button } from "@/components/ui/button";
import { FormTextInput } from "@/components/ui/form-field";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { isWeb } from "@/constants/platform";
import { useToast } from "@/contexts/toast-context";
import { useDaemonConfig } from "@/hooks/use-daemon-config";
import { useSessionStore } from "@/stores/session-store";
import { useBotSheetHeader } from "@/agent-profiles/settings/bot-modal-chrome";
import { copyToClipboard } from "@/utils/copy-to-clipboard";
import type { Theme } from "@/styles/theme";

const ThemedVolume2 = withUnistyles(Volume2);
const ThemedLoadingSpinner = withUnistyles(LoadingSpinner);
const mutedIconMapping = (theme: Theme) => ({ color: theme.colors.foregroundMuted });

export type VoiceFilterTab = "all" | "zh" | "en" | "default" | "personal";

export interface BreezeblueVoiceGalleryModalProps {
  serverId: string;
  visible: boolean;
  onClose: () => void;
  onSelectedDefault?: (voiceId: string) => void;
}

export function filterBreezeblueVoices(
  voices: readonly VideoBreezeblueVoiceSummary[],
  query: string,
  languageFilter: VoiceFilterTab,
): VideoBreezeblueVoiceSummary[] {
  const normalized = query.trim().toLowerCase();
  return voices.filter((voice) => {
    const lang = (voice.languageCode ?? "").toLowerCase();
    if (languageFilter === "zh" && !lang.startsWith("zh")) return false;
    if (languageFilter === "en" && !lang.startsWith("en")) return false;
    if (!normalized) return true;
    const haystack = [
      voice.voiceId,
      voice.name,
      voice.languageCode,
      voice.gender,
      voice.age,
      voice.tone,
      voice.accent,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function formatVoiceSelectionSnippet(voice: VideoBreezeblueVoiceSummary): string {
  return voice.name ? `${voice.name} (${voice.voiceId})` : voice.voiceId;
}

function buildVoiceMeta(voice: VideoBreezeblueVoiceSummary): string {
  return [voice.languageCode, voice.gender, voice.age, voice.tone, voice.accent]
    .filter(Boolean)
    .join(" · ");
}

export function BreezeblueVoiceGalleryModal({
  serverId,
  visible,
  onClose,
  onSelectedDefault,
}: BreezeblueVoiceGalleryModalProps): ReactElement | null {
  if (!visible) return null;
  return (
    <BreezeblueVoiceGalleryContent
      serverId={serverId}
      onClose={onClose}
      onSelectedDefault={onSelectedDefault}
    />
  );
}

function BreezeblueVoiceGalleryContent({
  serverId,
  onClose,
  onSelectedDefault,
}: {
  serverId: string;
  onClose: () => void;
  onSelectedDefault?: (voiceId: string) => void;
}): ReactElement {
  const { t } = useTranslation();
  const toast = useToast();
  const client = useSessionStore((state) => state.sessions[serverId]?.client ?? null);
  const { config, patchConfig } = useDaemonConfig(serverId);
  const currentDefaultVoiceId = config?.breezeblue?.defaultVoiceId ?? "";
  const isConfigured = config?.breezeblue?.hasApiKey === true;

  const [voices, setVoices] = useState<VideoBreezeblueVoiceSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<VoiceFilterTab>("all");
  const [sampleText, setSampleText] = useState(
    t("settings.host.tools.breezeblueTts.gallery.defaultSampleText"),
  );
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [savingVoiceId, setSavingVoiceId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());

  const stopPlayback = useCallback(() => {
    if (isWeb && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingVoiceId(null);
  }, []);

  useEffect(() => stopPlayback, [stopPlayback]);

  const loadVoices = useCallback(
    async (tab: VoiceFilterTab) => {
      if (!client) {
        setLoadError(t("common.errors.daemonClientUnavailable"));
        return;
      }
      setLoading(true);
      setLoadError(null);
      try {
        const voiceType = tab === "default" || tab === "personal" ? tab : undefined;
        const result = await client.listBreezeblueVoices({
          pageSize: 100,
          ...(voiceType ? { voiceType } : {}),
        });
        if (result.error) {
          setVoices([]);
          setLoadError(result.error);
          return;
        }
        setVoices(result.voices);
      } catch (error) {
        setVoices([]);
        setLoadError(
          error instanceof Error
            ? error.message
            : t("settings.host.tools.breezeblueTts.gallery.loadFailed"),
        );
      } finally {
        setLoading(false);
      }
    },
    [client, t],
  );

  useEffect(() => {
    if (!isConfigured) return;
    void loadVoices(filterTab);
  }, [filterTab, isConfigured, loadVoices]);

  const visibleVoices = useMemo(
    () => filterBreezeblueVoices(voices, search, filterTab),
    [filterTab, search, voices],
  );

  const playUrl = useCallback(
    async (voiceId: string, url: string) => {
      if (!isWeb) {
        setPreviewError(t("settings.host.tools.breezeblueTts.gallery.playbackUnsupported"));
        return;
      }
      stopPlayback();
      const audio = new Audio(url);
      audioRef.current = audio;
      setPlayingVoiceId(voiceId);
      audio.addEventListener("ended", () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setPlayingVoiceId(null);
        }
      });
      audio.addEventListener("error", () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setPlayingVoiceId(null);
          setPreviewError(t("settings.host.tools.breezeblueTts.gallery.previewFailed"));
        }
      });
      await audio.play();
    },
    [stopPlayback, t],
  );

  const handlePreview = useCallback(
    (voice: VideoBreezeblueVoiceSummary) => {
      if (playingVoiceId === voice.voiceId) {
        stopPlayback();
        return;
      }
      if (!client) {
        setPreviewError(t("common.errors.daemonClientUnavailable"));
        return;
      }
      setPreviewError(null);
      setPreviewingVoiceId(voice.voiceId);
      void (async () => {
        try {
          const text = sampleText.trim();
          const cacheKey = `${voice.voiceId}:${text}`;
          const directUrl = voice.previewUrl;
          const cachedUrl = audioCacheRef.current.get(cacheKey);
          if (directUrl && !text) {
            await playUrl(voice.voiceId, directUrl);
            return;
          }
          if (cachedUrl) {
            await playUrl(voice.voiceId, cachedUrl);
            return;
          }
          if (directUrl) {
            audioCacheRef.current.set(cacheKey, directUrl);
            await playUrl(voice.voiceId, directUrl);
            return;
          }
          const response = await client.previewBreezeblueVoice({
            voiceId: voice.voiceId,
            ...(text ? { text } : {}),
          });
          if (response.error || !response.audioDataUrl) {
            throw new Error(
              response.error ?? t("settings.host.tools.breezeblueTts.gallery.previewFailed"),
            );
          }
          audioCacheRef.current.set(cacheKey, response.audioDataUrl);
          await playUrl(voice.voiceId, response.audioDataUrl);
        } catch (error) {
          setPreviewError(
            error instanceof Error
              ? error.message
              : t("settings.host.tools.breezeblueTts.gallery.previewFailed"),
          );
          setPlayingVoiceId(null);
        } finally {
          setPreviewingVoiceId(null);
        }
      })();
    },
    [client, playUrl, playingVoiceId, sampleText, stopPlayback, t],
  );

  const handleSetDefault = useCallback(
    (voice: VideoBreezeblueVoiceSummary) => {
      if (savingVoiceId) return;
      setSavingVoiceId(voice.voiceId);
      void (async () => {
        try {
          const updated = await patchConfig({ breezeblue: { defaultVoiceId: voice.voiceId } });
          if (!updated) throw new Error(t("workspace.terminal.hostDisconnected"));
          onSelectedDefault?.(voice.voiceId);
          toast.show(
            t("settings.host.tools.breezeblueTts.gallery.defaultSaved", {
              voice: formatVoiceSelectionSnippet(voice),
            }),
            { variant: "success" },
          );
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : t("settings.host.tools.breezeblueTts.saveFailed"),
          );
        } finally {
          setSavingVoiceId(null);
        }
      })();
    },
    [onSelectedDefault, patchConfig, savingVoiceId, t, toast],
  );

  const handleCopyVoice = useCallback(
    (voice: VideoBreezeblueVoiceSummary) => {
      void (async () => {
        try {
          await copyToClipboard(formatVoiceSelectionSnippet(voice));
          toast.show(t("settings.host.tools.breezeblueTts.gallery.copied"), {
            variant: "success",
          });
        } catch {
          toast.error(t("settings.host.tools.breezeblueTts.gallery.copyFailed"));
        }
      })();
    },
    [t, toast],
  );

  const header = useBotSheetHeader(
    t("settings.host.tools.breezeblueTts.gallery.title"),
    t("settings.host.tools.breezeblueTts.gallery.subtitle"),
  );

  const filterOptions: { id: VoiceFilterTab; label: string }[] = useMemo(
    () => [
      { id: "all", label: t("settings.host.tools.breezeblueTts.gallery.filters.all") },
      { id: "zh", label: t("settings.host.tools.breezeblueTts.gallery.filters.zh") },
      { id: "en", label: t("settings.host.tools.breezeblueTts.gallery.filters.en") },
      { id: "default", label: t("settings.host.tools.breezeblueTts.gallery.filters.default") },
      { id: "personal", label: t("settings.host.tools.breezeblueTts.gallery.filters.personal") },
    ],
    [t],
  );

  const handleRefresh = useCallback(() => {
    setResetKey((value) => value + 1);
    void loadVoices(filterTab);
  }, [filterTab, loadVoices]);

  return (
    <AdaptiveModalSheet
      visible
      header={header}
      onClose={onClose}
      desktopMaxWidth={620}
      testID="breezeblue-voice-gallery-modal"
    >
      <View style={styles.root}>
        <View style={styles.controls}>
          <FormTextInput
            initialValue={search}
            resetKey={resetKey}
            onChangeText={setSearch}
            placeholder={t("settings.host.tools.breezeblueTts.gallery.searchPlaceholder")}
            testID="breezeblue-voice-search"
          />
          <FormTextInput
            initialValue={sampleText}
            resetKey={0}
            onChangeText={setSampleText}
            placeholder={t("settings.host.tools.breezeblueTts.gallery.samplePlaceholder")}
            testID="breezeblue-voice-sample-text"
          />
          <View style={styles.filterRow}>
            {filterOptions.map((option) => (
              <FilterChip
                key={option.id}
                id={option.id}
                label={option.label}
                active={filterTab === option.id}
                onSelect={setFilterTab}
              />
            ))}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={Search}
              onPress={handleRefresh}
              disabled={loading || !isConfigured}
              testID="breezeblue-voice-refresh"
            >
              {t("settings.host.tools.breezeblueTts.gallery.refresh")}
            </Button>
          </View>
        </View>

        {!isConfigured ? (
          <View style={styles.stateBox}>
            <ThemedVolume2 size={20} uniProps={mutedIconMapping} />
            <Text style={styles.mutedText}>
              {t("settings.host.tools.breezeblueTts.gallery.missingApiKey")}
            </Text>
          </View>
        ) : null}

        {previewError ? <Text style={styles.errorText}>{previewError}</Text> : null}
        {loadError ? <Text style={styles.errorText}>{loadError}</Text> : null}

        {loading ? (
          <View style={styles.stateBox}>
            <ThemedLoadingSpinner size="small" uniProps={mutedIconMapping} />
            <Text style={styles.mutedText}>
              {t("settings.host.tools.breezeblueTts.gallery.loading")}
            </Text>
          </View>
        ) : null}

        {!loading && isConfigured && !loadError && visibleVoices.length === 0 ? (
          <View style={styles.stateBox}>
            <Text style={styles.mutedText}>
              {t("settings.host.tools.breezeblueTts.gallery.empty")}
            </Text>
          </View>
        ) : null}

        <ScrollView style={styles.listScroll} contentContainerStyle={styles.listContent}>
          {visibleVoices.map((voice) => (
            <VoiceRow
              key={voice.voiceId}
              voice={voice}
              isDefault={voice.voiceId === currentDefaultVoiceId}
              isPlaying={playingVoiceId === voice.voiceId}
              isPreviewLoading={previewingVoiceId === voice.voiceId}
              isSaving={savingVoiceId === voice.voiceId}
              onPreview={handlePreview}
              onSetDefault={handleSetDefault}
              onCopy={handleCopyVoice}
            />
          ))}
        </ScrollView>
      </View>
    </AdaptiveModalSheet>
  );
}

function FilterChip({
  id,
  label,
  active,
  onSelect,
}: {
  id: VoiceFilterTab;
  label: string;
  active: boolean;
  onSelect: (id: VoiceFilterTab) => void;
}) {
  const handlePress = useCallback(() => onSelect(id), [id, onSelect]);
  return (
    <Button
      variant={active ? "default" : "secondary"}
      size="sm"
      onPress={handlePress}
      testID={`breezeblue-voice-filter-${id}`}
    >
      {label}
    </Button>
  );
}

function VoiceRow({
  voice,
  isDefault,
  isPlaying,
  isPreviewLoading,
  isSaving,
  onPreview,
  onSetDefault,
  onCopy,
}: {
  voice: VideoBreezeblueVoiceSummary;
  isDefault: boolean;
  isPlaying: boolean;
  isPreviewLoading: boolean;
  isSaving: boolean;
  onPreview: (voice: VideoBreezeblueVoiceSummary) => void;
  onSetDefault: (voice: VideoBreezeblueVoiceSummary) => void;
  onCopy: (voice: VideoBreezeblueVoiceSummary) => void;
}) {
  const { t } = useTranslation();
  const handlePreview = useCallback(() => onPreview(voice), [onPreview, voice]);
  const handleSetDefault = useCallback(() => onSetDefault(voice), [onSetDefault, voice]);
  const handleCopy = useCallback(() => onCopy(voice), [onCopy, voice]);
  const meta = buildVoiceMeta(voice);

  return (
    <View style={styles.voiceCard} testID={`breezeblue-voice-row-${voice.voiceId}`}>
      <View style={styles.voiceInfo}>
        <View style={styles.voiceTitleRow}>
          <Text style={styles.voiceName} numberOfLines={1}>
            {voice.name || voice.voiceId}
          </Text>
          {isDefault ? (
            <StatusBadge
              label={t("settings.host.tools.breezeblueTts.gallery.defaultBadge")}
              variant="success"
              size="xs"
            />
          ) : null}
        </View>
        {meta ? (
          <Text style={styles.mutedText} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
        <Text style={styles.idText} numberOfLines={1}>
          {voice.voiceId}
        </Text>
      </View>
      <View style={styles.voiceActions}>
        <Button
          variant={isPlaying ? "default" : "secondary"}
          size="sm"
          leftIcon={isPlaying ? Square : Play}
          loading={isPreviewLoading}
          disabled={isPreviewLoading}
          onPress={handlePreview}
          testID={`breezeblue-voice-preview-${voice.voiceId}`}
        >
          {isPlaying
            ? t("settings.host.tools.breezeblueTts.gallery.stop")
            : t("settings.host.tools.breezeblueTts.gallery.preview")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          leftIcon={Copy}
          onPress={handleCopy}
          accessibilityLabel={t("settings.host.tools.breezeblueTts.gallery.copyId")}
          testID={`breezeblue-voice-copy-${voice.voiceId}`}
        >
          {t("settings.host.tools.breezeblueTts.gallery.copyId")}
        </Button>
        <Button
          variant={isDefault ? "outline" : "default"}
          size="sm"
          leftIcon={isDefault ? Check : undefined}
          loading={isSaving}
          disabled={isDefault || isSaving}
          onPress={handleSetDefault}
          testID={`breezeblue-voice-use-${voice.voiceId}`}
        >
          {isDefault
            ? t("settings.host.tools.breezeblueTts.gallery.currentDefault")
            : t("settings.host.tools.breezeblueTts.gallery.setDefault")}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.spacing[3],
    paddingVertical: theme.spacing[2],
  },
  controls: {
    gap: theme.spacing[2],
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing[1.5],
  },
  listScroll: {
    maxHeight: 420,
  },
  listContent: {
    gap: theme.spacing[2],
    paddingBottom: theme.spacing[2],
  },
  voiceCard: {
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
    padding: theme.spacing[3],
    gap: theme.spacing[2],
  },
  voiceInfo: {
    gap: theme.spacing[0.5],
  },
  voiceTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  voiceName: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
    flexShrink: 1,
  },
  idText: {
    color: theme.colors.foregroundExtraMuted,
    fontSize: theme.fontSize.sm,
  },
  mutedText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  errorText: {
    color: theme.colors.statusDanger,
    fontSize: theme.fontSize.sm,
  },
  stateBox: {
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[2],
    paddingVertical: theme.spacing[6],
  },
  voiceActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: theme.spacing[1.5],
  },
}));
