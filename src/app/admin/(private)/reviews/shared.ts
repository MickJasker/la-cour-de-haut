import { formOptions } from "@tanstack/react-form-nextjs";
import { z } from "zod";

const defaultValues: ReviewFormValues = {
  authorName: "",
  rating: 5,
  reviewDate: "",
  source: "airbnb",
  originalBody: "",
  published: false,
};

export const reviewFormOpts = formOptions({ defaultValues });

export const reviewSourceSchema = z.enum([
  "airbnb",
  "natuurhuisje",
  "direct",
  "google",
]);

export const reviewFormClientSchema = z.object({
  authorName: z.string().min(1, "Vereist"),
  rating: z.number().int().min(1).max(5),
  reviewDate: z.string().min(1, "Vereist"),
  source: reviewSourceSchema,
  originalBody: z.string().min(1, "Vereist"),
  published: z.boolean(),
});

// Server schema handles FormData strings (numbers and booleans come in as strings).
export const reviewFormServerSchema = z.object({
  authorName: z.string().min(1, "Vereist"),
  rating: z.coerce.number().int().min(1).max(5),
  reviewDate: z
    .string()
    .min(1, "Vereist")
    .regex(/^\d{4}-\d{2}-\d{2}/, "Ongeldige datum"),
  source: reviewSourceSchema,
  originalBody: z.string().min(1, "Vereist"),
  published: z.preprocess((v) => v === "true" || v === true, z.boolean()),
});

export type ReviewFormValues = z.infer<typeof reviewFormClientSchema>;
