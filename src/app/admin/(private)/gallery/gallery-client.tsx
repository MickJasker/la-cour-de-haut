"use client";

import { useTransition, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { LocaleStatus } from "@/components/locale-status";
import { presentLocales } from "@/lib/translation/present-locales";
import { useSortableList } from "@/hooks/use-sortable-list";
import { SortableList, SortableRow } from "../sortable-list";
import { uploadAdminImage } from "../upload-file";
import {
  uploadGalleryImageAction,
  togglePublishedAction,
  deleteGalleryImageAction,
  reorderGalleryImagesAction,
  saveAltTextAction,
  type SaveAltTextActionState,
} from "./actions";
import type { AltText } from "@/db/schema";
import type { galleryImage } from "@/db/schema";

type GalleryImage = typeof galleryImage.$inferSelect;

function GalleryAltTextDialog({
  imageId,
  initialAltText,
}: {
  imageId: string;
  initialAltText: AltText | null | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [nl, setNl] = useState(initialAltText?.nl ?? "");
  const [isPending, startTransition] = useTransition();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveFailures, setSaveFailures] =
    useState<SaveAltTextActionState["failures"]>(undefined);

  // Reset nl to the latest server value when the dialog opens (avoids stale
  // state after a background RSC re-render updates initialAltText).
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setNl(initialAltText?.nl ?? "");
      setSaveFailures(undefined);
    }
  }

  function handleSave() {
    setSaveError(null);
    startTransition(async () => {
      try {
        const result = await saveAltTextAction(imageId, nl);
        setSaveFailures(result.failures);
        // Keep the dialog open when translation failed so the owner can see
        // the warning below — otherwise it would close before being visible.
        if (!result.failures?.length) {
          setOpen(false);
        }
      } catch {
        setSaveError("Opslaan mislukt. Probeer het opnieuw.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" type="button">
          Alt-tekst
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Alt-tekst bewerken</DialogTitle>
          <DialogDescription className="sr-only">
            Beschrijf de afbeelding voor schermlezers en zoekmachines.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Label htmlFor={`alt-${imageId}`}>Alt-tekst (NL)</Label>
          <Input
            id={`alt-${imageId}`}
            value={nl}
            onChange={(e) => setNl(e.target.value)}
            placeholder="Beschrijf de afbeelding in het Nederlands"
          />
          <LocaleStatus present={presentLocales([initialAltText])} />
          {saveError && <p className="text-sm text-destructive">{saveError}</p>}
          {saveFailures?.length ? (
            <p className="text-sm text-amber-700">
              Vertaling naar {saveFailures.join(", ")} is mislukt — opnieuw
              geprobeerd bij volgende opslag.
            </p>
          ) : null}
          <Button onClick={handleSave} disabled={isPending || nl.trim() === ""}>
            {isPending ? "Opslaan en vertalen…" : "Opslaan"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function GalleryRow({
  image,
  onSetPublished,
  onDelete,
}: {
  image: GalleryImage;
  onSetPublished: (id: string, published: boolean) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <SortableRow
      id={image.id}
      testId={`gallery-row-${image.id}`}
      className="flex-wrap bg-cream-50 md:flex-nowrap"
    >
      <div className="relative w-16 h-16 shrink-0">
        <Image
          src={image.imageUrl}
          alt=""
          fill
          className="object-cover rounded"
          sizes="64px"
        />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-stone-500 font-mono truncate">
          {image.imageUrl}
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3 md:shrink-0 md:flex-nowrap">
        <div className="flex items-center gap-1.5">
          <Checkbox
            id={`pub-${image.id}`}
            checked={image.published}
            disabled={isPending}
            onCheckedChange={(checked) => {
              startTransition(async () => {
                await onSetPublished(image.id, checked === true);
              });
            }}
          />
          <Label htmlFor={`pub-${image.id}`} className="text-xs">
            Gepubliceerd
          </Label>
        </div>
        <GalleryAltTextDialog
          imageId={image.id}
          initialAltText={image.altText}
        />
        <Button
          variant="ghost"
          size="sm"
          disabled={isPending}
          onClick={() => {
            startTransition(async () => {
              await onDelete(image.id);
            });
          }}
        >
          Verwijderen
        </Button>
      </div>
    </SortableRow>
  );
}

export function GalleryList({ images }: { images: GalleryImage[] }) {
  const list = useSortableList(images, {
    setPublished: togglePublishedAction,
    remove: deleteGalleryImageAction,
    reorder: reorderGalleryImagesAction,
  });

  return (
    <SortableList
      id="gallery-sortable"
      testId="gallery-list"
      list={list}
      emptyText="Nog geen afbeeldingen geüpload."
    >
      {(image) => (
        <GalleryRow
          key={image.id}
          image={image}
          onSetPublished={list.setPublished}
          onDelete={list.remove}
        />
      )}
    </SortableList>
  );
}

// Reads a File's real pixel dimensions in the browser, before it's uploaded.
// Client-side only — preserves the invariant that server actions never read
// file bytes (see upload-file.ts, #103). Never throws: any failure (decode
// error, or a zero/NaN width or height) resolves to null so the caller can
// fall back to storing no dimensions, which must never block the upload.
//
// NB: createImageBitmap applies EXIF orientation, so for a rotated photo these
// are the *displayed* (post-rotation) dimensions — whereas the backfill script
// (scripts/backfill-gallery-dimensions.mts, probe-image-size) reads *pre*-
// orientation dimensions. EXIF correction is explicitly out of scope for #103;
// a future EXIF issue should reconcile these two ingest paths.
async function readImageDimensions(
  file: File,
): Promise<{ width: number; height: number } | null> {
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    if (!width || !height || Number.isNaN(width) || Number.isNaN(height)) {
      return null;
    }
    return { width, height };
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

export function UploadForm() {
  const [files, setFiles] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function addFiles(list: FileList | null) {
    if (!list) return;
    const images = Array.from(list).filter(
      (f) =>
        f.type.startsWith("image/") ||
        /\.(jpe?g|png|webp|gif|avif)$/i.test(f.name),
    );
    setFiles((prev) => [...prev, ...images]);
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function handleUpload() {
    if (files.length === 0) return;
    const filesToUpload = [...files];
    // startTransition is required so Next.js sends back updated RSC after each
    // server action and re-renders GalleryList with the new images.
    startTransition(async () => {
      for (let i = 0; i < filesToUpload.length; i++) {
        setProgress(`Uploaden ${i + 1} / ${filesToUpload.length}…`);
        // The file streams straight from the browser to Vercel Blob; the
        // action only ever receives the resulting URL string. See #98.
        const file = filesToUpload[i]!;
        const dimensions = await readImageDimensions(file);
        const imageUrl = await uploadAdminImage(file, "gallery");
        await uploadGalleryImageAction(imageUrl, dimensions);
      }
      setFiles([]);
      setProgress(null);
    });
  }

  const isUploading = isPending;

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          addFiles(e.dataTransfer.files);
        }}
        className={cn(
          "relative border-2 border-dashed rounded-lg p-8 text-center transition-colors",
          isDragOver
            ? "border-primary bg-primary/5"
            : "border-stone-200 hover:border-stone-400",
          isUploading && "pointer-events-none opacity-60",
        )}
      >
        {/* Transparent overlay input — covers the zone so clicks open the picker */}
        <input
          data-testid="gallery-file-input"
          type="file"
          accept="image/*"
          multiple
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          onChange={(e) => addFiles(e.target.files)}
        />
        <p className="text-sm text-stone-500 pointer-events-none">
          Sleep afbeeldingen hierheen, of{" "}
          <span className="text-primary underline">bladeren</span>
        </p>
        <p className="text-xs text-stone-400 mt-1 pointer-events-none">
          PNG, JPG, WebP
        </p>
      </div>

      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((f, i) => (
            <li
              key={i}
              className="flex items-center justify-between text-sm text-stone-600 bg-stone-50 rounded px-3 py-1.5"
            >
              <span className="truncate">{f.name}</span>
              <button
                type="button"
                onClick={() => removeFile(i)}
                className="ml-3 text-stone-400 hover:text-stone-700 shrink-0"
                aria-label={`${f.name} verwijderen`}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {(files.length > 0 || isUploading) && (
        <Button onClick={handleUpload} disabled={isUploading}>
          {isUploading
            ? progress
            : `${files.length} afbeelding${files.length !== 1 ? "en" : ""} uploaden`}
        </Button>
      )}
    </div>
  );
}
