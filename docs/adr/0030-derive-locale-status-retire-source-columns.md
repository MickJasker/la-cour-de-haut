# ADR-0030: Derive locale status from filled locales; retire the authored `*_source` columns

**Status:** Accepted

Supersedes in part [ADR-0003](./0003-jsonb-i18n-columns.md) (the parallel `_source` column) and [ADR-0016](./0016-auto-translate-on-save.md) (the clause retaining `_source`). [ADR-0014](./0014-review-original-language.md) is untouched. Mentions of these columns in [ADR-0015](./0015-poi-rich-text-detail.md), [ADR-0017](./0017-basic-prose-content-blocks.md) and [ADR-0020](./0020-owner-managed-pages.md) (`detail_source`, `value_source`, seeded slots marked `machine`) are historical.

## Context

ADR-0003 paired every translatable `jsonb` column with a `_source` map so that re-translation would not overwrite hand-edited locales. ADR-0016 removed hand-editing, and with it the protection, but kept the columns to record provenance and to leave the door open for a future translation-review feature.

For authored content that provenance is now a constant: Dutch is written by the owner, every other locale is machine output. The public site never reads it. The one consumer was the admin locale badge, which only tested which keys existed, and read `titleSource` alone for POIs and pages. A failed body or detail translation therefore still showed green.

## Decision

- **Seven authored columns are retired:** `poi.{title,body,detail}_source`, `page.{title,body}_source`, `gallery_image.alt_text_source`, `content_block.value_source`. No code selects them or gives them a value (generated inserts still name them, see Consequences).
- **`review.body_source` stays.** Which slot is the guest's own words varies per review, and the public "translated from" marker depends on it (ADR-0014).
- **The badge is derived from content.** `presentLocales` reports a locale as present only when every field with a Dutch source has that locale filled, across all translatable fields of the entity. Blank strings and text-less rich text count as missing. Dutch is the authored slot, so it always shows as present, and an entity with nothing written yet shows only Dutch. The review form reads the filled slots of `review.body` directly.
- **Expand, then contract, across two deployments.** `pnpm build` runs migrations while the previous deployment still serves traffic. This step relaxes `NOT NULL` on the four mandatory columns, so old and new code can both write. A later deployment (#219) drops all seven.
- **Until the drop, selects on the affected tables named their columns** (a temporary `src/db/live-columns.ts`, removed with the columns). Drizzle's bare `.select()` names every column in the schema, so without this the "unused" columns would still be read, and dropping them would break the deployment that is live during the drop.

## Considered alternatives

- **Keep the columns for a future review workflow.** Rejected: approving or editing translations needs richer data than `human | machine` (who, when, against which source text), so these columns would not serve it.
- **Drop the columns in one step.** Rejected: the live deployment still names them in its queries, so POI and page reads would fail until the new deployment took over.

## Consequences

- Some POIs and pages that showed green may now show amber. That is an existing gap becoming visible; saving the entity again fills it (ADR-0016's gap-fill).
- Drizzle inserts also name every schema column, passing `DEFAULT` for the omitted ones. While the later drop is rolling out, creating a POI or page, uploading a gallery image, or saving a content block can fail until the new deployment is live. Public reads and other saves are unaffected. Accepted for a single owner and a window of minutes: run the drop when nobody is editing.
- Rolling back to a deployment from before the drop breaks the same inserts, and one from before this decision breaks reads too.
