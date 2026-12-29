import { Resend, type WebhookEventPayload } from "resend";
import { sendBackupAlert } from "@/lib/backup-alert";
import {
  clearDeliveryFailures,
  isDeliveryFailure,
  recordDeliveryFailure,
} from "@/lib/delivery-failures";
import { errorLabel } from "@/lib/error-label";

/**
 * Resend's delivery reports. Public, so the signature is the authentication.
 *
 * Resend retries on anything but a 2xx: answer 2xx only once the event is fully
 * processed, so that an outage here delays an event instead of losing it.
 */
export async function POST(request: Request) {
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("RESEND_WEBHOOK_SECRET is not configured");
    return new Response("Webhook not configured", { status: 500 });
  }

  const payload = await request.text();
  const messageId = request.headers.get("svix-id") ?? "";

  let event: WebhookEventPayload;
  try {
    // Verifying makes no API call, but the constructor insists on a key.
    event = new Resend("unused").webhooks.verify({
      payload,
      headers: {
        id: messageId,
        timestamp: request.headers.get("svix-timestamp") ?? "",
        signature: request.headers.get("svix-signature") ?? "",
      },
      webhookSecret,
    });
  } catch (err) {
    console.error("Rejected Resend webhook:", errorLabel(err));
    return new Response("Invalid signature", { status: 400 });
  }

  try {
    await processEvent(messageId, event);
  } catch (err) {
    console.error(
      `Failed to process Resend webhook ${messageId} (${event.type}):`,
      errorLabel(err),
    );
    return new Response("Processing failed", { status: 500 });
  }

  return new Response(null, { status: 200 });
}

async function processEvent(messageId: string, event: WebhookEventPayload) {
  if (isDeliveryFailure(event)) {
    await recordDeliveryFailure(messageId, event);
    await sendBackupAlert(messageId);
  }
  if (event.type === "suppression.removed")
    await clearDeliveryFailures(event.data.email, new Date(event.created_at));
}
