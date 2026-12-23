"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useSortableList } from "@/hooks/use-sortable-list";
import { SortableList, SortableRow } from "../sortable-list";
import {
  deleteReviewAction,
  toggleReviewPublishedAction,
  reorderReviewsAction,
} from "./actions";
import type { review } from "@/db/schema";
import Link from "next/link";

type Review = typeof review.$inferSelect;

const SOURCE_LABELS: Record<string, string> = {
  airbnb: "AirBnB",
  natuurhuisje: "Natuurhuisje",
  google: "Google",
  direct: "direct",
};

function ReviewRow({
  r,
  onSetPublished,
  onDelete,
}: {
  r: Review;
  onSetPublished: (id: string, published: boolean) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <SortableRow
      id={r.id}
      testId={`review-row-${r.id}`}
      className="bg-cream-50"
    >
      <div className="flex-1 min-w-0 flex flex-col gap-2 md:grid md:grid-cols-[1fr_auto_auto_auto] md:gap-x-4 md:items-center">
        <div className="min-w-0">
          <p className="font-medium text-sm truncate">{r.authorName}</p>
          <p className="text-xs text-stone-500 truncate">
            {"★".repeat(r.rating)}
            {"☆".repeat(5 - r.rating)} · {r.reviewDate} ·{" "}
            {SOURCE_LABELS[r.source] ?? r.source}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:contents">
          <div className="flex items-center gap-1.5 shrink-0">
            <Checkbox
              id={`pub-${r.id}`}
              checked={r.published}
              disabled={isPending}
              onCheckedChange={(checked) => {
                startTransition(async () => {
                  await onSetPublished(r.id, checked === true);
                });
              }}
            />
            <Label htmlFor={`pub-${r.id}`} className="text-xs">
              Gepubliceerd
            </Label>
          </div>
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/admin/reviews/${r.id}/edit`}>Bewerken</Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                await onDelete(r.id);
              });
            }}
          >
            Verwijderen
          </Button>
        </div>
      </div>
    </SortableRow>
  );
}

export function ReviewsList({ reviews }: { reviews: Review[] }) {
  const list = useSortableList(reviews, {
    setPublished: toggleReviewPublishedAction,
    remove: deleteReviewAction,
    reorder: reorderReviewsAction,
  });

  return (
    <SortableList
      id="reviews-sortable"
      list={list}
      emptyText="Nog geen beoordelingen."
    >
      {(r) => (
        <ReviewRow
          key={r.id}
          r={r}
          onSetPublished={list.setPublished}
          onDelete={list.remove}
        />
      )}
    </SortableList>
  );
}
