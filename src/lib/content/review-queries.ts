import { getDb } from "@/db";
import { review } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";

/** Published reviews in display order, all locales. */
export async function getPublishedReviews() {
  "use cache: remote"; // not plain "use cache", see ADR-0031
  cacheLife("max");
  cacheTag(CACHE_TAGS.reviews);

  return getDb()
    .select()
    .from(review)
    .where(eq(review.published, true))
    .orderBy(asc(review.sortOrder));
}
