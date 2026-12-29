import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { emailDeliveryFailure } from "@/db/schema";
import { getBaseUrl } from "@/lib/base-url";
import {
  DELIVERY_FAILURE_REASON,
  formatFailureTime,
} from "@/lib/delivery-failure-copy";
import { escapeHtml, sendEmail } from "@/lib/email";

/**
 * Emails the backup address about a recorded failure for the owner's address.
 * Failures for any other address, the backup address included, send nothing, so
 * a failing alert can never cause another one.
 */
export async function sendBackupAlert(messageId: string): Promise<void> {
  const owner = process.env.OWNER_EMAIL?.toLowerCase();
  const backup = process.env.OWNER_BACKUP_EMAIL;
  if (!owner || !backup || backup.toLowerCase() === owner) return;

  const db = getDb();
  // Read back rather than taken from the insert: on a retry the row already
  // exists, and may still miss its alert.
  const unalerted = and(
    eq(emailDeliveryFailure.messageId, messageId),
    eq(emailDeliveryFailure.recipient, owner),
    isNull(emailDeliveryFailure.backupAlertSentAt),
  );
  const [failure] = await db
    .select()
    .from(emailDeliveryFailure)
    .where(unalerted);
  if (!failure) return;

  await sendEmail({
    to: backup,
    // Covers a retry after the alert was sent but could not be recorded.
    idempotencyKey: `backup-alert/${messageId}`,
    subject: "E-mail aan de eigenaar niet afgeleverd",
    html: `
      <h2>E-mail aan de eigenaar niet afgeleverd</h2>
      <p>Een e-mail van de website aan ${escapeHtml(failure.recipient)} is niet afgeleverd. Meldingen van nieuwe boekingsaanvragen komen mogelijk niet aan.</p>
      <table cellpadding="6" style="border-collapse:collapse">
        <tr><th align="left">Reden</th><td>${escapeHtml(DELIVERY_FAILURE_REASON[failure.type])}</td></tr>
        <tr><th align="left">Tijdstip</th><td>${escapeHtml(formatFailureTime(failure.occurredAt))}</td></tr>
        <tr><th align="left">Onderwerp</th><td>${escapeHtml(failure.subject)}</td></tr>
      </table>
      <p>Controleer of er aanvragen gemist zijn: <a href="${getBaseUrl()}/admin/bookings">bekijk de boekingen</a>.</p>
    `,
  });

  await db
    .update(emailDeliveryFailure)
    .set({ backupAlertSentAt: new Date() })
    .where(unalerted);
}
