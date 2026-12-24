"use server";

import {
  createServerValidate,
  ServerValidateError,
  initialFormState,
} from "@tanstack/react-form-nextjs";
import { revalidatePath, updateTag } from "next/cache";
import { getDb } from "@/db";
import { review } from "@/db/schema";
import { eq, max } from "drizzle-orm";
import { verifySession } from "@/lib/auth/session";
import { translateReviewBody } from "@/lib/translation/translate";
import { resolveReviewTranslation } from "@/lib/translation/resolve-review-translation";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { reviewFormOpts, reviewFormServerSchema } from "./shared";

export type ReviewActionState = {
  success: boolean;
  errorMap: { onServer?: unknown };
  values: unknown;
  errors: unknown[];
  /** Set after a successful create, so the create form can save again as an update. */
  savedId?: string;
  failures?: string[];
  languageUndetected?: boolean;
};

const serverValidate = createServerValidate({
  ...reviewFormOpts,
  onServerValidate: ({ value }) => {
    const result = reviewFormServerSchema.safeParse(value);
    if (!result.success) {
      return result.error.issues[0]?.message ?? "Validatie mislukt";
    }
  },
});

function invalidate() {
  revalidatePath("/admin/reviews");
  updateTag(CACHE_TAGS.reviews);
}

async function nextReviewSortOrder(
  db: ReturnType<typeof getDb>,
): Promise<number> {
  const [row] = await db.select({ last: max(review.sortOrder) }).from(review);
  return (row?.last ?? 0) + 10;
}

export async function createReviewAction(
  _prev: unknown,
  formData: FormData,
): Promise<ReviewActionState> {
  await verifySession();
  try {
    const data = await serverValidate(formData);
    const originalBody = data.originalBody.trim();
    const { originalLocale, body, bodySource, failures } =
      await resolveReviewTranslation({
        originalBody,
        translate: translateReviewBody,
      });
    const id = crypto.randomUUID();
    const db = getDb();
    await db.insert(review).values({
      id,
      authorName: data.authorName,
      rating: data.rating,
      reviewDate: data.reviewDate,
      source: data.source,
      originalLocale,
      originalBody,
      body,
      bodySource,
      published: data.published,
      sortOrder: await nextReviewSortOrder(db),
    });
    invalidate();
    return {
      ...initialFormState,
      success: true,
      savedId: id,
      failures: failures.length ? failures : undefined,
      languageUndetected: originalLocale === "und",
    };
  } catch (e) {
    if (e instanceof ServerValidateError) {
      return { ...e.formState, success: false };
    }
    throw e;
  }
}

export async function updateReviewAction(
  id: string,
  _prev: unknown,
  formData: FormData,
): Promise<ReviewActionState> {
  await verifySession();
  try {
    const data = await serverValidate(formData);
    const originalBody = data.originalBody.trim();
    const db = getDb();
    const [existing] = await db
      .select({
        originalBody: review.originalBody,
        originalLocale: review.originalLocale,
        body: review.body,
        bodySource: review.bodySource,
      })
      .from(review)
      .where(eq(review.id, id));
    const { originalLocale, body, bodySource, failures } =
      await resolveReviewTranslation({
        originalBody,
        stored: existing,
        translate: translateReviewBody,
      });
    await db
      .update(review)
      .set({
        authorName: data.authorName,
        rating: data.rating,
        reviewDate: data.reviewDate,
        source: data.source,
        originalLocale,
        originalBody,
        body,
        bodySource,
        published: data.published,
      })
      .where(eq(review.id, id));
    invalidate();
    return {
      ...initialFormState,
      success: true,
      failures: failures.length ? failures : undefined,
      languageUndetected: originalLocale === "und",
    };
  } catch (e) {
    if (e instanceof ServerValidateError) {
      return { ...e.formState, success: false };
    }
    throw e;
  }
}

export async function deleteReviewAction(id: string) {
  await verifySession();
  const db = getDb();
  await db.delete(review).where(eq(review.id, id));
  invalidate();
}

export async function toggleReviewPublishedAction(
  id: string,
  published: boolean,
) {
  await verifySession();
  const db = getDb();
  await db.update(review).set({ published }).where(eq(review.id, id));
  invalidate();
}

export async function reorderReviewsAction(ids: string[]) {
  await verifySession();
  const db = getDb();
  const [first, ...rest] = ids.map((id, index) =>
    db
      .update(review)
      .set({ sortOrder: index * 10 })
      .where(eq(review.id, id)),
  );
  // Drizzle query builders are thenables, so compare instead of truthiness.
  if (first === undefined) return;
  // One transaction, so a failed reorder leaves the saved order intact.
  await db.batch([first, ...rest]);
  invalidate();
}
