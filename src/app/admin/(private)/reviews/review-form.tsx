"use client";

import {
  initialFormState,
  mergeForm,
  revalidateLogic,
  useForm,
  useTransform,
} from "@tanstack/react-form-nextjs";
import { useActionState, useEffect, startTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Field, FieldError, FieldGroup, FieldSet } from "@/components/ui/field";
import { StarPicker } from "./star-picker";
import { DatePicker } from "./date-picker";
import {
  createReviewAction,
  updateReviewAction,
  type ReviewActionState,
} from "./actions";
import { reviewFormOpts, reviewFormClientSchema } from "./shared";
import { LocaleStatus } from "@/components/locale-status";
import { locales } from "@/i18n/routing";
import type { review } from "@/db/schema";

type Review = typeof review.$inferSelect;

const inputClass =
  "flex h-9 w-full rounded-lg border border-input bg-cream-50 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

export function ReviewForm({ existing }: { existing?: Review }) {
  const router = useRouter();

  async function saveReview(
    prev: ReviewActionState,
    formData: FormData,
  ): Promise<ReviewActionState> {
    // A create with a translation warning keeps this form open, so saving again
    // must update that review instead of inserting a second one.
    const id = existing?.id ?? prev.savedId;
    if (!id) return createReviewAction(prev, formData);
    const next = await updateReviewAction(id, prev, formData);
    return { ...next, savedId: id };
  }

  const [state, formAction, isPending] = useActionState<
    ReviewActionState,
    FormData
  >(saveReview, { ...initialFormState, success: false });

  const defaults = existing
    ? {
        authorName: existing.authorName,
        rating: existing.rating,
        reviewDate: existing.reviewDate,
        source: existing.source as "airbnb" | "natuurhuisje" | "direct",
        originalBody: existing.originalBody,
        published: existing.published,
      }
    : undefined;

  const form = useForm({
    ...reviewFormOpts,
    ...(defaults ? { defaultValues: defaults } : {}),
    validators: { onDynamic: reviewFormClientSchema },
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    transform: useTransform(
      (baseForm) =>
        state.values !== undefined ? mergeForm(baseForm, state) : baseForm,
      [state],
    ),
    onSubmit: ({ value }) => {
      const fd = new FormData();
      fd.set("authorName", value.authorName);
      fd.set("rating", String(value.rating));
      fd.set("reviewDate", value.reviewDate);
      fd.set("source", value.source);
      fd.set("originalBody", value.originalBody);
      fd.set("published", String(value.published));
      startTransition(() => formAction(fd));
    },
  });

  const hasWarning = !!state.failures?.length || !!state.languageUndetected;

  useEffect(() => {
    // Stay on the form when there is a warning, so the owner can see it.
    if (state.success && !hasWarning) router.push("/admin/reviews");
  }, [state.success, hasWarning, router]);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <FieldSet>
          <form.Field name="authorName">
            {(field) => (
              <Field data-field="authorName">
                <Label htmlFor="authorName">Auteur</Label>
                <Input
                  id="authorName"
                  name={field.name}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  placeholder="e.g. Marie D."
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
        </FieldSet>

        <FieldSet>
          <form.Field name="rating">
            {(field) => (
              <Field data-field="rating">
                <Label>Beoordeling</Label>
                <input
                  type="hidden"
                  name={field.name}
                  value={field.state.value}
                />
                <StarPicker
                  value={field.state.value}
                  onChange={(v) => field.handleChange(v)}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
        </FieldSet>

        <FieldSet>
          <form.Field name="reviewDate">
            {(field) => (
              <Field data-field="reviewDate">
                <Label>Beoordelingsdatum</Label>
                <input
                  type="hidden"
                  name={field.name}
                  value={field.state.value}
                />
                <DatePicker
                  value={field.state.value}
                  onChange={(v) => field.handleChange(v)}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
        </FieldSet>

        <FieldSet>
          <form.Field name="source">
            {(field) => (
              <Field data-field="source">
                <Label htmlFor="source">Bron</Label>
                <select
                  id="source"
                  name={field.name}
                  value={field.state.value}
                  onChange={(e) =>
                    field.handleChange(
                      e.target.value as
                        | "airbnb"
                        | "natuurhuisje"
                        | "direct"
                        | "google",
                    )
                  }
                  onBlur={field.handleBlur}
                  className={inputClass}
                >
                  <option value="airbnb">AirBnB</option>
                  <option value="natuurhuisje">Natuurhuisje</option>
                  <option value="google">Google</option>
                  <option value="direct">direct</option>
                </select>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
        </FieldSet>

        <FieldSet>
          <form.Field name="originalBody">
            {(field) => (
              <Field data-field="body">
                <Label htmlFor="body">Recensie</Label>
                <textarea
                  id="body"
                  name={field.name}
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                  rows={5}
                  placeholder="Plak de recensietekst hier in de oorspronkelijke taal…"
                  className={`${inputClass} h-auto resize-y`}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
        </FieldSet>

        <FieldSet>
          <form.Field name="published">
            {(field) => (
              <Field data-field="published">
                <input
                  type="hidden"
                  name={field.name}
                  value={String(field.state.value)}
                />
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="published"
                    checked={field.state.value}
                    onCheckedChange={(checked) =>
                      field.handleChange(checked === true)
                    }
                  />
                  <Label htmlFor="published">Gepubliceerd</Label>
                </div>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
        </FieldSet>

        <FieldSet>
          <LocaleStatus
            present={
              existing
                ? locales.filter((locale) => existing.body[locale])
                : ["nl"]
            }
          />
        </FieldSet>

        {state.languageUndetected ? (
          <p className="text-sm text-amber-700">
            De taal van de recensie is niet herkend — opnieuw geprobeerd bij
            volgende opslag.
          </p>
        ) : null}
        {state.failures?.length ? (
          <p className="text-sm text-amber-700">
            Vertaling naar {state.failures.join(", ")} is mislukt — opnieuw
            geprobeerd bij volgende opslag.
          </p>
        ) : null}

        <FieldSet>
          <div className="flex gap-3">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Opslaan en vertalen…" : "Opslaan"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => router.push("/admin/reviews")}
            >
              Annuleren
            </Button>
          </div>
        </FieldSet>
      </FieldGroup>
    </form>
  );
}
