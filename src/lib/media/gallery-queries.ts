import { getDb } from "@/db";
import { galleryImage } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";

/** Published gallery images in display order, all locales. */
export async function getPublishedGalleryImages() {
  "use cache: remote"; // not plain "use cache", see ADR-0031
  cacheLife("max");
  cacheTag(CACHE_TAGS.gallery);

  return getDb()
    .select({
      id: galleryImage.id,
      imageUrl: galleryImage.imageUrl,
      altText: galleryImage.altText,
      width: galleryImage.width,
      height: galleryImage.height,
    })
    .from(galleryImage)
    .where(eq(galleryImage.published, true))
    .orderBy(asc(galleryImage.sortOrder));
}
