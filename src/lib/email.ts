import "server-only";
import { Resend } from "resend";

export const escapeHtml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  /** Resend sends a message once per key, for 24 hours. */
  idempotencyKey?: string;
};

/**
 * The single delivery path for every email: it either sends or throws, so
 * callers can treat a resolved promise as "accepted by Resend".
 *
 * The Resend client resolves with an `error` field on rejected messages and
 * network failures instead of throwing, hence the explicit check.
 *
 * `E2E_TESTING` selects a deterministic no-op explicitly, so the Playwright
 * suite never relies on an unconfigured transport looking like a success.
 */
export async function sendEmail({
  idempotencyKey,
  ...message
}: EmailMessage): Promise<void> {
  if (process.env.E2E_TESTING) return;

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error(
      `RESEND_API_KEY is not configured; cannot send "${message.subject}"`,
    );
  }

  const { error } = await new Resend(apiKey).emails.send(
    {
      from: process.env.RESEND_FROM ?? "noreply@lacourdehaut.fr",
      ...message,
    },
    ...(idempotencyKey ? [{ idempotencyKey }] : []),
  );
  if (error) {
    throw new Error(
      `Resend rejected the email: ${error.name}: ${error.message}`,
    );
  }
}
