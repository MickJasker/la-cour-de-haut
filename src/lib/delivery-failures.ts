import "server-only";
import type { WebhookEventPayload } from "resend";
import { and, eq, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { emailDeliveryFailure } from "@/db/schema";

type DeliveryFailure = Pick<
  typeof emailDeliveryFailure.$inferInsert,
  "type" | "detail"
>;

const FAILURE_EVENTS = [
  "email.bounced",
  "email.complained",
  "email.suppressed",
  "email.failed",
] as const;

type DeliveryFailureEvent = Extract<
  WebhookEventPayload,
  { type: (typeof FAILURE_EVENTS)[number] }
>;

export const isDeliveryFailure = (
  event: WebhookEventPayload,
): event is DeliveryFailureEvent =>
  FAILURE_EVENTS.some((type) => type === event.type);

function describeFailure(event: DeliveryFailureEvent): DeliveryFailure {
  switch (event.type) {
    case "email.bounced":
      return { type: "bounced", detail: event.data.bounce.message };
    case "email.complained":
      return { type: "complained", detail: null };
    case "email.suppressed":
      return { type: "suppressed", detail: event.data.suppressed.message };
    case "email.failed":
      return { type: "failed", detail: event.data.failed.reason };
  }
}

/** Records one failure per recipient; a redelivered event changes nothing. */
export async function recordDeliveryFailure(
  messageId: string,
  event: DeliveryFailureEvent,
): Promise<void> {
  const failure = describeFailure(event);
  await getDb()
    .insert(emailDeliveryFailure)
    .values(
      event.data.to.map((recipient) => ({
        messageId,
        emailId: event.data.email_id,
        recipient: recipient.toLowerCase(),
        subject: event.data.subject,
        occurredAt: new Date(event.created_at),
        ...failure,
      })),
    )
    .onConflictDoNothing();
}

/**
 * Resolves an address's failures by deleting them. `before` spares the later
 * ones, because Resend's events can arrive out of order.
 */
export async function clearDeliveryFailures(
  recipient: string,
  before?: Date,
): Promise<void> {
  await getDb()
    .delete(emailDeliveryFailure)
    .where(
      and(
        eq(emailDeliveryFailure.recipient, recipient.toLowerCase()),
        before && lt(emailDeliveryFailure.occurredAt, before),
      ),
    );
}
