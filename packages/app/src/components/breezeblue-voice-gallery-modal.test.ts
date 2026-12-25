import { describe, expect, it } from "vitest";
import type { VideoBreezeblueVoiceSummary } from "@getpaseo/protocol/messages";
import {
  filterBreezeblueVoices,
  formatVoiceSelectionSnippet,
} from "./breezeblue-voice-gallery-modal";

const voices: VideoBreezeblueVoiceSummary[] = [
  {
    voiceId: "voc_zh_1",
    name: "Xiaobei",
    languageCode: "zh-CN",
    gender: "female",
    tone: "warm",
  },
  {
    voiceId: "voc_en_1",
    name: "Marcus",
    languageCode: "en-US",
    gender: "male",
    tone: "crisp",
  },
];

describe("breezeblue-voice-gallery-modal helpers", () => {
  it("filters by language tab and search query", () => {
    expect(filterBreezeblueVoices(voices, "", "zh").map((v) => v.voiceId)).toEqual(["voc_zh_1"]);
    expect(filterBreezeblueVoices(voices, "", "en").map((v) => v.voiceId)).toEqual(["voc_en_1"]);
    expect(filterBreezeblueVoices(voices, "warm", "all").map((v) => v.voiceId)).toEqual([
      "voc_zh_1",
    ]);
    expect(filterBreezeblueVoices(voices, "voc_en", "all").map((v) => v.voiceId)).toEqual([
      "voc_en_1",
    ]);
  });

  it("formats copyable voice selection snippet", () => {
    expect(formatVoiceSelectionSnippet(voices[0]!)).toBe("Xiaobei (voc_zh_1)");
    expect(formatVoiceSelectionSnippet({ voiceId: "voc_plain" })).toBe("voc_plain");
  });
});
