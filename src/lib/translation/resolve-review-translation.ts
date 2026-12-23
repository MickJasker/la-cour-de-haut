import {
  buildReviewBody,
  type ReviewBody,
  type ReviewBodySource,
} from "./review-i18n";
import {
  DISPLAY_LOCALES,
  type DisplayLocale,
  type ReviewTranslationResult,
} from "./types";

export type ReviewTranslation = {
  originalLocale: string;
  body: ReviewBody;
  bodySource: ReviewBodySource;
};

export type StoredReviewTranslation = ReviewTranslation & {
  originalBody: string;
};

function missingLocales(
  originalLocale: string,
  body: ReviewBody,
): DisplayLocale[] {
  return DISPLAY_LOCALES.filter(
    (locale) => locale !== originalLocale && !body[locale]?.trim(),
  );
}

/**
 * Decides which translations a review needs on save and what to store when some
 * or all of them fail (ADR-0016). Never throws for a translation failure.
 *
 * The translator is injected so every case is unit-testable without Google.
 */
export async function resolveReviewTranslation(input: {
  originalBody: string;
  /** The stored row; undefined on create. */
  stored?: StoredReviewTranslation;
  translate: (
    text: string,
    sourceLocale: string,
    targets: readonly DisplayLocale[],
  ) => Promise<ReviewTranslationResult>;
}): Promise<ReviewTranslation & { failures: DisplayLocale[] }> {
  const { originalBody, stored, translate } = input;

  const kept = stored?.originalBody === originalBody ? stored : undefined;
  const sourceLocale = kept?.originalLocale ?? "und";
  const targets =
    sourceLocale === "und"
      ? DISPLAY_LOCALES
      : missingLocales(sourceLocale, kept?.body ?? {});

  let result: ReviewTranslationResult = {
    detectedSource: sourceLocale,
    translations: {},
  };
  if (targets.length > 0) {
    try {
      result = await translate(originalBody, sourceLocale, targets);
    } catch {
      // The empty result stands: what was kept is stored again, and the locales
      // still missing are reported below.
    }
  }

  const fresh = buildReviewBody({
    originalLocale: result.detectedSource,
    originalBody,
    translations: result.translations,
  });
  const body = { ...kept?.body, ...fresh.body };

  return {
    originalLocale: result.detectedSource,
    body,
    bodySource: { ...kept?.bodySource, ...fresh.bodySource },
    failures: missingLocales(result.detectedSource, body),
  };
}
