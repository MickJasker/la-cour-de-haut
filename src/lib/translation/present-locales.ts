import type { SerializedEditorState } from "lexical";
import { locales, type Locale } from "@/i18n/routing";
import { hasEditorText } from "@/lib/content/lexical/empty-state";
import type { Localized } from "@/lib/translation/localized-field";

type AuthoredValue = string | SerializedEditorState;

function isFilled(value: AuthoredValue | undefined): boolean {
  if (!value) return false;
  return typeof value === "string" ? value.trim() !== "" : hasEditorText(value);
}

/**
 * The locales in which an authored entity is complete (ADR-0030): a target
 * locale counts only when every field with a Dutch source has it filled, so a
 * translation that failed for one field is not hidden by the others.
 *
 * Dutch is the authored slot, never a translation, so it is always present.
 * With no Dutch source anywhere there is nothing translated to report either.
 */
export function presentLocales(
  fields: readonly (Localized<AuthoredValue> | null | undefined)[],
): Locale[] {
  const translatable = fields.filter((field) => field && isFilled(field.nl));
  return locales.filter(
    (locale) =>
      locale === "nl" ||
      (translatable.length > 0 &&
        translatable.every((field) => isFilled(field?.[locale]))),
  );
}
