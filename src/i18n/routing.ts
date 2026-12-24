export const locales = ["nl", "en", "fr", "de"] as const;
export const defaultLocale = "nl" as const;

export type Locale = (typeof locales)[number];

export function hasLocale(value: unknown): value is Locale {
  return locales.some((locale) => locale === value);
}
