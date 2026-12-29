"use client";
import { useActionState } from "react";
import { dismissDeliveryAlertAction } from "./delivery-alert-actions";

export function DismissDeliveryAlert({ recipient }: { recipient: string }) {
  const [state, dismiss, isPending] = useActionState(
    dismissDeliveryAlertAction.bind(null, recipient),
    null,
  );

  return (
    <form action={dismiss} className="mt-1">
      <button
        type="submit"
        disabled={isPending}
        className="cursor-pointer underline hover:text-stone-600 disabled:opacity-50"
      >
        Markeer als afgehandeld
      </button>
      {state?.error && <p className="font-medium">{state.error}</p>}
    </form>
  );
}
