import { createHmac } from "node:crypto";

/** The headers Resend sends with a webhook, signed for `body` (Standard Webhooks). */
export function signWebhook(
  secret: string,
  messageId: string,
  body: string,
): Record<string, string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac(
    "sha256",
    Buffer.from(secret.replace(/^whsec_/, ""), "base64"),
  )
    .update(`${messageId}.${timestamp}.${body}`)
    .digest("base64");

  return {
    "svix-id": messageId,
    "svix-timestamp": String(timestamp),
    "svix-signature": `v1,${signature}`,
  };
}
