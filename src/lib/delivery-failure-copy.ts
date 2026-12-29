import type { emailDeliveryFailure } from "@/db/schema";

export const DELIVERY_FAILURE_REASON: Record<
  (typeof emailDeliveryFailure.$inferSelect)["type"],
  string
> = {
  bounced: "De mailserver van de ontvanger heeft de e-mail geweigerd.",
  complained: "De e-mail is als spam gemarkeerd.",
  suppressed:
    "Het adres is geblokkeerd na een eerdere weigering of spammelding.",
  failed: "Het versturen is mislukt.",
};

export function formatFailureTime(date: Date) {
  return date.toLocaleString("nl-NL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  });
}
