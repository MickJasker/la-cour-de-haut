import { contentBlock, galleryImage, page, poi } from "./schema";

/**
 * Select projections that leave out the retired authored `*_source` columns
 * (ADR-0030). Drizzle's bare `.select()` names every column in the schema, so
 * a deployment using it would start failing the moment a later deployment's
 * migration drops them. Once the columns are gone from `schema.ts`, delete this
 * module and go back to `.select()`.
 */
export const poiColumns = {
  id: poi.id,
  slug: poi.slug,
  title: poi.title,
  body: poi.body,
  detail: poi.detail,
  imageUrl: poi.imageUrl,
  distanceKm: poi.distanceKm,
  sortOrder: poi.sortOrder,
  published: poi.published,
  createdAt: poi.createdAt,
};

export const pageColumns = {
  id: page.id,
  slug: page.slug,
  title: page.title,
  body: page.body,
  published: page.published,
  system: page.system,
  createdAt: page.createdAt,
  updatedAt: page.updatedAt,
};

export const galleryImageColumns = {
  id: galleryImage.id,
  imageUrl: galleryImage.imageUrl,
  sortOrder: galleryImage.sortOrder,
  published: galleryImage.published,
  createdAt: galleryImage.createdAt,
  altText: galleryImage.altText,
  width: galleryImage.width,
  height: galleryImage.height,
};

export const contentBlockColumns = {
  key: contentBlock.key,
  value: contentBlock.value,
};

export type Poi = Pick<typeof poi.$inferSelect, keyof typeof poiColumns>;
export type Page = Pick<typeof page.$inferSelect, keyof typeof pageColumns>;
export type GalleryImage = Pick<
  typeof galleryImage.$inferSelect,
  keyof typeof galleryImageColumns
>;
