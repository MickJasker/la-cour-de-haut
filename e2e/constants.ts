import path from "path";

export const authFile = path.join(__dirname, ".auth/owner.json");

/** Test-only: signs the webhook events that specs send to the e2e servers. */
export const WEBHOOK_SECRET = `whsec_${Buffer.from("e2e-signing-secret").toString("base64")}`;
