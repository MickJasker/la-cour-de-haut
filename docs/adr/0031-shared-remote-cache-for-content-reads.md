# ADR-0031: Content reads use the shared remote cache

**Status:** Accepted

Applies the finding in the 2026-07-26 amendment to [ADR-0024](./0024-cached-ical-export-feed.md) to public content. Tag invalidation on save ([ADR-0016](./0016-auto-translate-on-save.md)) is unchanged.

## Context

Prod Neon started about 70 times a day (about 9.5 hours awake), and every sampled start was triggered by a public page render. Two causes combined:

1. **Pages re-rendered every minute.** `getSettings()` used `cacheLife("minutes")`. A page takes the shortest lifetime of anything it reads, so the home, POI and booking pages got `Revalidate 1m` in the build output while the rest of their content was set to 30 days. Almost every visit triggered a re-render of a page that looked static.
2. **Each re-render went to the database.** Plain `"use cache"` is in memory, per function instance, and does not persist on Vercel (ADR-0024). A home page render on a cold instance ran all 11 content queries.

## Decision

- Every database read behind a public content page is a query function with `"use cache: remote"`, `cacheLife("max")` and its existing tag. This covers settings, pages, content blocks, reviews, POIs, the gallery, and the sitemap and JSON-LD reads.
- **No plain `"use cache"` around a content read.** Section components and `[slug]/page.tsx` had one, and it was removed. Next's built-in handler keeps both the entries and the record of invalidated tags in process memory, and `updateTag` reaches only the instance that ran it. A warm instance could therefore rebuild a page from an old section after a save elsewhere, and store that page for 30 days. We reproduced this with two local servers sharing a remote store. Vercel can replace the built-in handler and does not document how its version behaves here, so we do not rely on it.
- Two plain `"use cache"` functions remain, and neither holds content: the render time used for relative review dates, and the footer marker described next.
- When the footer cannot read a legal page it drops that link instead of failing the page. That render also takes a one-minute lifetime, so the link returns soon after the database does.
- The cached value is the data for all locales, not the rendered section. One fill serves all four locales, so a save costs one database read per query instead of one per locale.
- `getSettings()` moves from `minutes` to `max`. Saving settings already calls `updateTag("settings")`.

Reads that stay uncached: the submit-time and confirm-time availability checks (`isRangeAvailable`) and the admin's iCal source reads (request-time by design, ADR-0005); the booking calendar's disabled days are cached under the `availability` tag (ADR-0005 amendment, 2026-12-24), everything in `/admin` except settings, and `/documents/{slug}` (unlisted, ADR-0019).

## Consequences

- A visit to an unchanged page is served from the static page. When a page does re-render, on any instance, it reads from the remote cache and leaves the database asleep.
- **Do not give a public read a shorter `cacheLife` without checking the `Revalidate` column of `next build`.** One short lifetime applies to every page that uses it. An e2e test guards the home page.
- Changes that bypass the save actions (SQL, scripts, migrations) no longer show up within a minute. They can stay hidden for up to 30 days, or until that content is saved in `/admin`.
- Relative review dates ("3 months ago") are computed at render time, so they can lag by weeks.
- Settings, which include the bank details, are now stored in Vercel's Runtime Cache as well as in function memory.
- An unknown slug is cached as "not found", but the first request for each distinct unknown slug still reaches the database.
