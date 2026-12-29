"use client";
import { useTransition } from "react";
import { dismissDeliveryAlertAction } from "./delivery-alert-actions";

export function DismissDeliveryAlert({ recipient }: { recipient: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <div className="mt-1">
      <button
        type="button"
        disabled={isPending}
        onClick={() =>
          startTransition(() => dismissDeliveryAlertAction(recipient))
        }
        className="cursor-pointer underline hover:text-stone-600 disabled:opacity-50"
      >
        Markeer als afgehandeld
      </button>
    </div>
  );
}
