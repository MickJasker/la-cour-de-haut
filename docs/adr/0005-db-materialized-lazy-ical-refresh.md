# ADR-0005: DB-materialized lazy refresh for inbound iCal, not fetch-layer ISR

**Status:** Accepted

## Context

Inbound platform feeds (Airbnb, Natuurhuisje, and future sources) must be fetched, parsed, and merged into busy intervals to drive the booking form's availability. The obvious Next.js approach is fetch-layer ISR — `fetch(url, { next: { revalidate: 3600 } })` — which is what issue #5 originally proposed ("cache via Next.js ISR").

But the owner needs per-source **sync health** (when did we last pull this feed, did it error). Fetch-layer ISR makes this impossible to record truthfully: `fetch` does not tell the caller whether a response was served from cache or freshly fetched, so a "last synced" write would fire on every render or never. Observability is inherently a write that must happen exactly when a real fetch occurs — which means we have to own the refresh rather than delegate it to opaque fetch caching.

## Decision

Model each feed as a first-class `ical_source` row that materializes its own last-known result (`cachedIntervals`, `lastSyncedAt`, `lastError`, `lastErrorAt`). Refresh **lazily on read**: `getBusyIntervals()` re-fetches a source only when it is older than 5 minutes, writes the result (or error) back to the row, and otherwise reads `cachedIntervals` directly. Live DB holds are merged on every call (never cached). The refresh write happens inside the server-action path, not bare render. This mirrors the lazy-on-read, no-cron philosophy of [ADR-0004](./0004-lazy-hold-expiry-no-cron.md).

## Consequences

- Accurate per-source observability surfaced in `/admin/settings`, written precisely when a fetch happens.
- A feed failure fails to **last-known-good** (`cachedIntervals` retained, `lastSyncedAt` not bumped, retry next read). A source that has _never_ synced contributes no busy dates (fail-open) — acceptable because the human confirm + bank-transfer step is the real double-booking safeguard.
- Two concurrent stale reads can both fetch and upsert. Idempotent and harmless at this traffic; not guarded.
- **Recurring events (`RRULE`) are not expanded.** Airbnb and Natuurhuisje publish concrete one-off blocks; a future source that uses recurrence rules would silently miss busy dates until expansion is added. _(Addressed in issue #32: `fetchIcalFeed` now expands `RRULE` occurrences — including `EXDATE`/`RECURRENCE-ID` overrides — bounded to a forward window matching the booking calendar's 12-month horizon; see `src/lib/ical-fetch.ts`.)_
- Diverges from the issue's literal "ISR" wording, but keeps the public surface off the network on most requests without a cron.

## Amendment (2026-12-24): the booking calendar's read is cached

Every `/book` render ran three DB reads (enabled sources, bookings, blocks) plus, when a source was stale, a feed fetch and write-back. Any query resets Neon's 5-minute autosuspend timer, so booking-page traffic kept prod compute awake (#279). Raising the refresh threshold alone cannot fix this, because the reads still happen on every render.

The calendar's disabled days (`getBookedDays`) are now read through a `"use cache: remote"` function tagged `availability`, with `revalidate` 30 min and `expire` 60 min. The cache fill does the work the render used to do: `refreshIcalSourcesIfStale`-style lazy refresh (5-minute threshold, unchanged), then the three reads. A cache hit touches the DB zero times. `connection()` stays outside the cache, so builds never prerender it.

- **The pull is unchanged in kind.** Airbnb and Natuurhuisje do not push, so feeds are still fetched actively, lazily, on the first request after the cache expires or is invalidated. Without visitors, nothing fetches, but the submit-time and confirm-time checks (below) still refresh stale sources themselves.
- **Display staleness:** up to about 60 minutes plus source age. An expired hold only over-blocks dates in the display. A new platform booking can look free in the display.
- **Safety:** `isRangeAvailable` (submit-time re-check, admin confirm guard) stays uncached and still refreshes stale sources, so a stale calendar cannot double-book.
- **Invalidation:** `updateTag("availability")` on booking status transitions, owner block create/delete, and every inbound iCal source action (add, edit, toggle, delete, force-refresh). It is a separate tag from `ical-export`, so editing a source does not refill the outbound feeds.
- **Failed attempts** count as attempts: staleness is measured from `max(lastSyncedAt, lastErrorAt)`, so a failing feed retries at the 5-minute cadence instead of on every uncached read. A source with no cached intervals (just added, URL changed, force-synced) is always re-fetched. `lastSyncedAt` and `lastError` keep their meaning, so `/admin/settings` stays truthful.
- Rejected: a scheduled refresh (a cron would itself keep Neon awake around the clock), and skipping the write when intervals are unchanged (the sync time must still be recorded).
- If post-deploy wake counts barely move, lengthen `revalidate` (2–3 hours) at the cost of more rejected-at-submit date picks.
