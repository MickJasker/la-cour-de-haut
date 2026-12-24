/**
 * Single source of truth for the `"use cache"` tags this app invalidates on
 * save (ADR-0016). A tag can have several cached reads and several saves that
 * invalidate it; using the same constant on both sides keeps a typo from
 * silently serving stale content with no error.
 *
 * `reviews` is included even though the review save flow stays outside the
 * shared authored-save pipeline (`src/lib/content/authored-save.ts`) — quoted
 * content translates from the guest's original locale, not Dutch (see
 * ADR-0014) — because the read/write tag-string duplication this module
 * fixes applies to it just the same.
 */
export const CACHE_TAGS = {
  poi: "poi",
  content: "content",
  gallery: "gallery",
  reviews: "reviews",
  pages: "pages",
  settings: "settings",
  // Read once in the `"use cache"` export-feed helper (`/api/ical/[token]`);
  // written by every mutation that changes exported busy-ness — booking status
  // transitions, owner block create/delete, and export token create/delete
  // (revocation). One tag for all token URLs, since every data change affects
  // every subscriber (ADR-0024).
  icalExport: "ical-export",
  // The booking calendar's cached disabled days (`getBookedDays`). Separate
  // from `icalExport` on purpose: sharing it would make every iCal source
  // edit refill the export feeds and wake Neon. Written by every mutation
  // that changes busy-ness: booking transitions, owner blocks, and inbound
  // iCal source edits.
  availability: "availability",
} as const;

export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS];
