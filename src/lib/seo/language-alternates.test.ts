import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { languageAlternates } from "./language-alternates";

describe("languageAlternates", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.com");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("maps every locale to its URL, with Dutch as x-default", () => {
    expect(languageAlternates("/book")).toEqual({
      nl: "https://example.com/nl/book",
      en: "https://example.com/en/book",
      fr: "https://example.com/fr/book",
      de: "https://example.com/de/book",
      "x-default": "https://example.com/nl/book",
    });
  });

  it("adds no trailing slash for the home page", () => {
    expect(languageAlternates("").nl).toBe("https://example.com/nl");
  });
});
