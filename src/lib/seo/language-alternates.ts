import { defaultLocale, locales } from "@/i18n/routing";
import { getBaseUrl } from "@/lib/base-url";

/** hreflang map for a locale-less path such as `/book`, or `""` for home. */
export function languageAlternates(path: string): Record<string, string> {
  const baseUrl = getBaseUrl();
  const languages: Record<string, string> = {};
  for (const locale of locales) {
    languages[locale] = `${baseUrl}/${locale}${path}`;
  }
  languages["x-default"] = `${baseUrl}/${defaultLocale}${path}`;
  return languages;
}
