import { formOptions } from "@tanstack/react-form-nextjs";
import { z } from "zod";

const defaultValues: PoiFormValues = {
  title: { nl: "" },
  body: { nl: "" },
  distanceKm: "",
  published: false,
};

export const poiFormOpts = formOptions({ defaultValues });

export const localizedStringSchema = z.object({
  nl: z.string().min(1, "Vereist"),
  en: z.string().optional(),
  fr: z.string().optional(),
  de: z.string().optional(),
});

export const poiFormClientSchema = z.object({
  title: localizedStringSchema,
  body: localizedStringSchema,
  distanceKm: z.string(),
  published: z.boolean(),
});

// Server schema handles FormData strings — title/body are JSON-encoded by the client
const parseJson = (v: unknown): unknown => {
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
};

export const poiFormServerSchema = z.object({
  title: z.preprocess(parseJson, localizedStringSchema),
  body: z.preprocess(parseJson, localizedStringSchema),
  distanceKm: z.string().optional(),
  published: z.preprocess((v) => v === "true" || v === true, z.boolean()),
});

export type PoiFormValues = z.infer<typeof poiFormClientSchema>;
