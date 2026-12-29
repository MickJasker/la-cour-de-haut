# ADR-0033: Show undelivered emails, reported by a Resend webhook

**Status:** Accepted

## Context

The site treats an email as sent once Resend accepts it. Bounces, spam complaints and suppressions come later, and nothing in the site showed them. In December 2026 a booking notification was reported as spam seconds after it was sent. Resend then blocked every later email to the owner, which was only noticed by chance.

## Decision

**A webhook, not polling.** Resend posts delivery events to `/api/webhooks/resend`.

- The route is public. The signature over the raw body is its only authentication, checked with the Resend SDK we already use. Without `RESEND_WEBHOOK_SECRET` it answers with a 500; it never skips the check.
- It answers 2xx only after the event is fully processed. Anything else makes Resend retry, so a short outage delays an event instead of losing it.
- Retries are safe because the webhook message id plus the recipient is the primary key.

**Resolving a failure deletes its rows.** A row in `email_delivery_failure` means an open problem, so there is no status column and no history. Rows hold an address and a subject line, which can contain a guest's name; deleting them keeps that data no longer than needed ([ADR-0029](./0029-delete-dead-bookings-outside-state-machine.md) takes the same line). The owner dismisses an address, or Resend reports that its suppression was removed. Because events can arrive out of order, a removal only clears failures that happened before it.

**A backup address for the owner's own failures.** The dashboard does not help if the owner stops opening it because notifications stopped. A failure for `OWNER_EMAIL` is therefore also emailed to a separately configured, optional backup address. Guest failures are not. A failure for the backup address is only shown on the dashboard and never emailed, so there can be no loop.

- The address is `OWNER_BACKUP_EMAIL`. Without it, or when it equals `OWNER_EMAIL`, nothing is sent.
- The row stores when the alert was sent, and only after sending succeeds. If sending fails, the endpoint answers with a 5xx and Resend's retry sends the missing alert.
- The alert carries an idempotency key based on the webhook message id. If it was sent but the row could not be updated, Resend drops the duplicate on the retry.

## Consequences

- The feature does nothing until the webhook is created in Resend and its secret is set in Vercel.
- Resend's own dashboard is the only record of past failures.
- The backup address should be at another mail provider than the owner's, or one filter could block both.
- Failures are not linked to a booking. The alert names the address and subject, and the owner finds the booking from there.
