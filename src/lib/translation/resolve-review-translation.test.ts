import { describe, it, expect, vi } from "vitest";
import {
  resolveReviewTranslation,
  type StoredReviewTranslation,
} from "./resolve-review-translation";

const complete: StoredReviewTranslation = {
  originalBody: "Lovely",
  originalLocale: "en",
  body: { en: "Lovely", nl: "Mooi", fr: "Joli", de: "Schön" },
  bodySource: { en: "human", nl: "machine", fr: "machine", de: "machine" },
};

describe("resolveReviewTranslation", () => {
  it("does not translate when the text is unchanged and nothing is missing", async () => {
    const translate = vi.fn();

    const result = await resolveReviewTranslation({
      originalBody: "Lovely",
      stored: complete,
      translate,
    });

    expect(translate).not.toHaveBeenCalled();
    expect(result).toEqual({
      originalLocale: "en",
      body: complete.body,
      bodySource: complete.bodySource,
      failures: [],
    });
  });

  describe("unchanged text with missing locales", () => {
    const partial: StoredReviewTranslation = {
      originalBody: "Lovely",
      originalLocale: "en",
      body: { en: "Lovely", nl: "Mooi" },
      bodySource: { en: "human", nl: "machine" },
    };

    it("requests only the missing locales, from the known source language", async () => {
      const translate = vi.fn().mockResolvedValue({
        detectedSource: "en",
        translations: { fr: "Joli", de: "Schön" },
      });

      const result = await resolveReviewTranslation({
        originalBody: "Lovely",
        stored: partial,
        translate,
      });

      expect(translate).toHaveBeenCalledExactlyOnceWith("Lovely", "en", [
        "fr",
        "de",
      ]);
      expect(result).toEqual({
        originalLocale: "en",
        body: complete.body,
        bodySource: complete.bodySource,
        failures: [],
      });
    });

    it("keeps every stored translation when translation fails completely", async () => {
      const result = await resolveReviewTranslation({
        originalBody: "Lovely",
        stored: partial,
        translate: vi.fn().mockRejectedValue(new Error("Google is down")),
      });

      expect(result).toEqual({
        originalLocale: "en",
        body: partial.body,
        bodySource: partial.bodySource,
        failures: ["fr", "de"],
      });
    });

    it("keeps every stored translation and adds the successes when it fails partially", async () => {
      const result = await resolveReviewTranslation({
        originalBody: "Lovely",
        stored: partial,
        translate: vi.fn().mockResolvedValue({
          detectedSource: "en",
          translations: { de: "Schön" },
        }),
      });

      expect(result).toEqual({
        originalLocale: "en",
        body: { en: "Lovely", nl: "Mooi", de: "Schön" },
        bodySource: { en: "human", nl: "machine", de: "machine" },
        failures: ["fr"],
      });
    });
  });

  describe("new or changed text", () => {
    it("detects the language and marks the guest's words as the human source", async () => {
      const translate = vi.fn().mockResolvedValue({
        detectedSource: "en",
        translations: { nl: "Mooi", fr: "Joli", de: "Schön" },
      });

      const result = await resolveReviewTranslation({
        originalBody: "Lovely",
        translate,
      });

      expect(translate).toHaveBeenCalledExactlyOnceWith("Lovely", "und", [
        "nl",
        "en",
        "fr",
        "de",
      ]);
      expect(result).toEqual({
        originalLocale: "en",
        body: complete.body,
        bodySource: complete.bodySource,
        failures: [],
      });
    });

    it("leaves failed locales empty, so the next save retries only those", async () => {
      const changed = await resolveReviewTranslation({
        originalBody: "Bel endroit",
        stored: complete,
        translate: vi.fn().mockResolvedValue({
          detectedSource: "fr",
          translations: { nl: "Mooie plek" },
        }),
      });

      expect(changed).toEqual({
        originalLocale: "fr",
        body: { fr: "Bel endroit", nl: "Mooie plek" },
        bodySource: { fr: "human", nl: "machine" },
        failures: ["en", "de"],
      });

      const retry = vi.fn().mockResolvedValue({
        detectedSource: "fr",
        translations: { en: "Lovely place", de: "Schöner Ort" },
      });
      await resolveReviewTranslation({
        originalBody: "Bel endroit",
        stored: { ...changed, originalBody: "Bel endroit" },
        translate: retry,
      });
      expect(retry).toHaveBeenCalledExactlyOnceWith("Bel endroit", "fr", [
        "en",
        "de",
      ]);
    });

    it("drops the old translations and the old language when translation fails completely", async () => {
      const result = await resolveReviewTranslation({
        originalBody: "Bel endroit",
        stored: complete,
        translate: vi.fn().mockRejectedValue(new Error("Google is down")),
      });

      expect(result).toEqual({
        originalLocale: "und",
        body: {},
        bodySource: {},
        failures: ["nl", "en", "fr", "de"],
      });
    });
  });

  describe("language not detected yet", () => {
    const undetected: StoredReviewTranslation = {
      originalBody: "Lovely",
      originalLocale: "und",
      body: { nl: "Mooi", en: "Lovely!", fr: "Joli", de: "Schön" },
      bodySource: {
        nl: "machine",
        en: "machine",
        fr: "machine",
        de: "machine",
      },
    };

    it("keeps und as the placeholder when a new review cannot be translated", async () => {
      const result = await resolveReviewTranslation({
        originalBody: "Lovely",
        translate: vi.fn().mockRejectedValue(new Error("Google is down")),
      });

      expect(result).toEqual({
        originalLocale: "und",
        body: {},
        bodySource: {},
        failures: ["nl", "en", "fr", "de"],
      });
    });

    it("tries again on the next save, even when every locale is filled", async () => {
      const result = await resolveReviewTranslation({
        originalBody: "Lovely",
        stored: undetected,
        translate: vi.fn().mockResolvedValue({
          detectedSource: "en",
          translations: { nl: "Mooi", fr: "Joli" },
        }),
      });

      expect(result).toEqual({
        originalLocale: "en",
        body: complete.body,
        bodySource: complete.bodySource,
        failures: [],
      });
    });

    it("keeps the stored translations when the next attempt fails too", async () => {
      const result = await resolveReviewTranslation({
        originalBody: "Lovely",
        stored: undetected,
        translate: vi.fn().mockRejectedValue(new Error("Google is down")),
      });

      expect(result).toEqual({
        originalLocale: "und",
        body: undetected.body,
        bodySource: undetected.bodySource,
        failures: [],
      });
    });
  });
});
