import { z } from "zod";
import type { TranslateAdapter } from "./adapter";
import {
  DISPLAY_LOCALES,
  type DisplayLocale,
  type ReviewTranslationResult,
  type TranslateTextOptions,
} from "./types";

const credentialsSchema = z.object({
  project_id: z.string(),
  client_email: z.string(),
  private_key: z.string(),
});

function isFulfilled<V>(
  result: PromiseSettledResult<V>,
): result is PromiseFulfilledResult<V> {
  return result.status === "fulfilled";
}

/**
 * Builds a Google Cloud Translation v3 client from the credentials JSON env
 * var, plus the `parent` resource path every request needs. Shared by both
 * the authored-content and quoted-content translate paths.
 */
async function getTranslationClient() {
  const credsJson = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
  if (!credsJson) {
    throw new Error(
      "GOOGLE_APPLICATION_CREDENTIALS_JSON environment variable is not set",
    );
  }

  const creds = credentialsSchema.parse(JSON.parse(credsJson));

  const [{ v3 }, { JWT }] = await Promise.all([
    import("@google-cloud/translate"),
    import("google-auth-library"),
  ]);
  const { TranslationServiceClient } = v3;

  const client = new TranslationServiceClient({
    authClient: new JWT({
      email: creds.client_email,
      key: creds.private_key,
      scopes: ["https://www.googleapis.com/auth/cloud-platform"],
    }),
    projectId: creds.project_id,
  });

  return { client, parent: `projects/${creds.project_id}/locations/global` };
}

/**
 * Source-aware translation for quoted content (reviews). Unlike
 * `translateText` (authored content, always Dutch→target), this translates
 * outward from an arbitrary original locale and never produces a machine
 * self-translation of the source slot. See ADR-0014.
 */
async function translateReviewBody(
  text: string,
  sourceLocale: string,
  requested: readonly DisplayLocale[] = DISPLAY_LOCALES,
): Promise<ReviewTranslationResult> {
  const isAutoDetect = sourceLocale === "und";
  const targets = requested.filter((l) => l !== sourceLocale);

  const { client, parent } = await getTranslationClient();

  // allSettled so a single locale's Google failure does not lose the others —
  // the owner must not lose ALL review translations because one locale call
  // rejected (see ADR-0016 "failures degrade, never block").
  const results = await Promise.allSettled(
    targets.map(async (locale) => {
      const [response] = await client.translateText({
        contents: [text],
        ...(isAutoDetect ? {} : { sourceLanguageCode: sourceLocale }),
        targetLanguageCode: locale,
        mimeType: "text/plain",
        parent,
      });
      return { locale, translation: response.translations?.[0] };
    }),
  );

  const firstFulfilled = results.find(isFulfilled);

  let detectedSource = sourceLocale;
  if (isAutoDetect) {
    if (!firstFulfilled) {
      throw new Error(
        "Google Translate failed for every target locale; cannot detect source language",
      );
    }
    const raw = firstFulfilled.value.translation?.detectedLanguageCode ?? "und";
    const [language = raw] = raw.split("-");
    detectedSource = language.toLowerCase();
  }

  const translations: ReviewTranslationResult["translations"] = {};
  for (const { value } of results.filter(isFulfilled)) {
    const { locale, translation } = value;
    // When auto-detection resolves to one of the four, that slot is the source
    // (seeded verbatim from original_body) — never a machine self-translation.
    if (isAutoDetect && locale === detectedSource) continue;
    if (!translation?.translatedText) continue;
    translations[locale] = translation.translatedText;
  }

  return { detectedSource, translations };
}

/**
 * Translates a single string into one target locale. Used by the auto-translate
 * save actions (ADR-0016) which need per-locale control (allSettled fan-out,
 * gap-fill, failure isolation) — callers compose the fan-out themselves by
 * calling this once per target locale.
 */
async function translateText(
  text: string,
  target: "en" | "fr" | "de",
  opts?: TranslateTextOptions,
): Promise<string> {
  const sourceLocale = opts?.sourceLocale ?? "nl";
  const mimeType = opts?.mimeType ?? "text/plain";

  const { client, parent } = await getTranslationClient();

  const result = await client.translateText({
    contents: [text],
    sourceLanguageCode: sourceLocale,
    targetLanguageCode: target,
    mimeType,
    parent,
  });

  const translated = result[0].translations?.[0]?.translatedText;
  if (!translated) {
    throw new Error("Google Translate returned an empty translation response");
  }

  return translated;
}

/** Real adapter: calls out to Google Cloud Translation v3. */
export const googleTranslateAdapter: TranslateAdapter = {
  translateReviewBody,
  translateText,
};
