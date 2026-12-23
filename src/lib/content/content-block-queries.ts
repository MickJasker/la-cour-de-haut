import { getDb } from "@/db";
import { contentBlock, type ContentBlockValue } from "@/db/schema";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";

/** Every content block by key, all locales; the caller picks key and locale. */
export async function getContentBlocks(): Promise<
  Partial<Record<string, ContentBlockValue>>
> {
  "use cache: remote"; // not plain "use cache", see ADR-0031
  cacheLife("max");
  cacheTag(CACHE_TAGS.content);

  const rows = await getDb()
    .select({ key: contentBlock.key, value: contentBlock.value })
    .from(contentBlock);

  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}
