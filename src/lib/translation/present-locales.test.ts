import { describe, it, expect } from "vitest";
import type { SerializedEditorState } from "lexical";
import { EMPTY_EDITOR_STATE } from "@/lib/content/lexical/empty-state";
import { presentLocales } from "./present-locales";

function editorState(text: string): SerializedEditorState {
  const textNode = { type: "text", version: 1, text };
  return { root: { ...EMPTY_EDITOR_STATE.root, children: [textNode] } };
}

const fullTitle = { nl: "Strand", en: "Beach", fr: "Plage", de: "Strand" };

describe("presentLocales", () => {
  it("reports every locale when all fields are fully translated", () => {
    expect(
      presentLocales([
        fullTitle,
        { nl: "Mooi", en: "Nice", fr: "Beau", de: "Schön" },
      ]),
    ).toEqual(["nl", "en", "fr", "de"]);
  });

  it("drops a locale that is missing from any one field", () => {
    const body = { nl: "Mooi", en: "Nice", de: "Schön" };
    expect(presentLocales([fullTitle, body])).toEqual(["nl", "en", "de"]);
  });

  it("treats a blank translation as missing", () => {
    expect(presentLocales([{ ...fullTitle, fr: "  " }])).toEqual([
      "nl",
      "en",
      "de",
    ]);
  });

  it("aggregates rich text with plain text, counting a text-less state as missing", () => {
    const detail = {
      nl: editorState("Wandelen"),
      en: editorState("Walking"),
      fr: EMPTY_EDITOR_STATE,
    };
    expect(presentLocales([fullTitle, detail])).toEqual(["nl", "en"]);
  });

  it("ignores absent fields and fields without a Dutch source", () => {
    expect(
      presentLocales([
        fullTitle,
        null,
        undefined,
        { nl: "" },
        { nl: EMPTY_EDITOR_STATE },
      ]),
    ).toEqual(["nl", "en", "fr", "de"]);
  });

  it("reports only Dutch when there is nothing to translate yet", () => {
    expect(presentLocales([])).toEqual(["nl"]);
    expect(presentLocales([null])).toEqual(["nl"]);
    expect(presentLocales([{ nl: "" }])).toEqual(["nl"]);
  });
});
