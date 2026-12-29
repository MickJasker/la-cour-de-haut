// @vitest-environment node
import { inspect } from "node:util";
import { NeonDbError } from "@neondatabase/serverless";
import { DrizzleQueryError, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { emailDeliveryFailure } from "@/db/schema";
import { computeDashboard } from "@/lib/booking/dashboard";
import { signWebhook } from "../../../../../e2e/webhook-signature";

type Row = typeof emailDeliveryFailure.$inferInsert;

// Stands in for Postgres, including the table's (message id, recipient) key.
const db = vi.hoisted(() => ({
  rows: new Map<string, Row>(),
  failing: false,
}));

vi.mock("@/db", () => ({
  getDb: () => ({
    insert: () => ({
      values: (rows: Row[]) => ({
        onConflictDoNothing: async () => {
          if (db.failing) throw queryError(rows);
          for (const row of rows) {
            const key = `${row.messageId} ${row.recipient}`;
            if (!db.rows.has(key)) db.rows.set(key, row);
          }
        },
      }),
    }),
    delete: () => ({
      where: async (condition: SQL) => {
        if (db.failing) throw queryError([...db.rows.values()]);
        const matches = rowFilter(condition);
        for (const [key, row] of db.rows) if (matches(row)) db.rows.delete(key);
      },
    }),
  }),
}));

import { POST } from "./route";

/** What Drizzle throws: the values are in its message, and in Postgres' detail. */
function queryError(rows: Row[]) {
  const values = rows.flatMap((row) => Object.values(row));
  const cause = new NeonDbError(`invalid input: ${values.join()}`);
  cause.code = "22P02";
  cause.detail = `Failing row contains (${values.join()})`;
  return new DrizzleQueryError("insert into ...", values, cause);
}

/** Evaluates a condition on the address and, if it has one, on the time. */
function rowFilter(condition: SQL): (row: Row) => boolean {
  const { sql, params } = new PgDialect().sqlToQuery(condition);
  const param = (comparison: RegExp) => {
    const position = comparison.exec(sql)?.[1];
    return position && String(params[Number(position) - 1]);
  };
  const recipient = param(/"recipient" = \$(\d+)/);
  const before = param(/"occurred_at" < \$(\d+)/);
  return (row) =>
    row.recipient === recipient &&
    (!before || row.occurredAt < new Date(before));
}

const SECRET = `whsec_${Buffer.from("vitest-signing-secret").toString("base64")}`;

function failureEvent(type: string, data: object = {}) {
  return {
    type,
    created_at: "2026-12-25T10:00:05.000Z",
    data: {
      email_id: "email-1",
      message_id: "<email-1@example.com>",
      created_at: "2026-12-25T10:00:00.000Z",
      from: "noreply@example.com",
      to: ["guest@example.com"],
      subject: "Uw reservering",
      ...data,
    },
  };
}

const bounced = (data: object = {}) =>
  failureEvent("email.bounced", {
    bounce: { message: "Mailbox full", type: "Transient", subType: "General" },
    ...data,
  });

function deliver(
  event: object,
  { id = "msg-1", headers }: { id?: string; headers?: HeadersInit } = {},
) {
  const body = JSON.stringify(event);
  return POST(
    new Request("http://localhost/api/webhooks/resend", {
      method: "POST",
      headers: headers ?? signWebhook(SECRET, id, body),
      body,
    }),
  );
}

const recorded = () => [...db.rows.values()];

describe("Resend webhook", () => {
  beforeEach(() => {
    db.rows.clear();
    db.failing = false;
    vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
    vi.stubEnv("RESEND_API_KEY", undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("records a bounced email", async () => {
    expect((await deliver(bounced())).status).toBe(200);

    expect(recorded()).toEqual([
      {
        messageId: "msg-1",
        emailId: "email-1",
        recipient: "guest@example.com",
        subject: "Uw reservering",
        type: "bounced",
        detail: "Mailbox full",
        occurredAt: new Date("2026-12-25T10:00:05.000Z"),
      },
    ]);
  });

  it("rejects a wrong signature", async () => {
    const body = JSON.stringify(bounced());
    const otherSecret = Buffer.from("another-secret").toString("base64");
    const headers = signWebhook(otherSecret, "msg-1", body);

    expect((await deliver(bounced(), { headers })).status).toBe(400);
    expect(recorded()).toEqual([]);
  });

  it("rejects a body that was changed after signing", async () => {
    const headers = signWebhook(SECRET, "msg-1", JSON.stringify(bounced()));
    const tampered = bounced({ to: ["owner@example.com"] });

    expect((await deliver(tampered, { headers })).status).toBe(400);
    expect(recorded()).toEqual([]);
  });

  it("rejects a request without a signature", async () => {
    expect((await deliver(bounced(), { headers: {} })).status).toBe(400);
    expect(recorded()).toEqual([]);
  });

  it("answers with a server error when the signing secret is not configured", async () => {
    vi.stubEnv("RESEND_WEBHOOK_SECRET", undefined);

    expect((await deliver(bounced())).status).toBe(500);
    expect(recorded()).toEqual([]);
  });

  it("answers with a server error when the database is unavailable, and records the retry", async () => {
    db.failing = true;
    expect((await deliver(bounced())).status).toBe(500);

    db.failing = false;
    expect((await deliver(bounced())).status).toBe(200);
    expect(recorded()).toHaveLength(1);
  });

  const logged = () =>
    inspect(vi.mocked(console.error).mock.calls, {
      depth: null,
      showHidden: true,
    });

  it("logs a database error without the address or subject", async () => {
    db.failing = true;
    await deliver(bounced());

    expect(logged()).toContain("msg-1");
    expect(logged()).toContain("email.bounced");
    expect(logged()).toContain("NeonDbError");
    expect(logged()).toContain("22P02");
    expect(logged()).not.toContain("guest@example.com");
    expect(logged()).not.toContain("Uw reservering");
  });

  it("logs a rejected webhook without its content", async () => {
    const body = "guest@example.com";
    const response = await POST(
      new Request("http://localhost/api/webhooks/resend", {
        method: "POST",
        headers: signWebhook(SECRET, "msg-1", body),
        body,
      }),
    );

    expect(response.status).toBe(400);
    expect(logged()).toContain("Rejected Resend webhook");
    expect(logged()).not.toContain("guest@");
  });

  it.each([
    {
      event: failureEvent("email.complained"),
      expected: { type: "complained", detail: null },
    },
    {
      event: failureEvent("email.suppressed", {
        suppressed: { message: "On the suppression list", type: "Complaint" },
      }),
      expected: { type: "suppressed", detail: "On the suppression list" },
    },
    {
      event: failureEvent("email.failed", {
        failed: { reason: "reached_daily_quota" },
      }),
      expected: { type: "failed", detail: "reached_daily_quota" },
    },
  ])("records $event.type", async ({ event, expected }) => {
    expect((await deliver(event)).status).toBe(200);
    expect(recorded()).toEqual([expect.objectContaining(expected)]);
  });

  it.each(["email.delivered", "email.delivery_delayed", "contact.created"])(
    "acknowledges and ignores %s",
    async (type) => {
      expect((await deliver(failureEvent(type))).status).toBe(200);
      expect(recorded()).toEqual([]);
    },
  );

  it("records a redelivered event once", async () => {
    await deliver(bounced());

    expect((await deliver(bounced())).status).toBe(200);
    expect(recorded()).toHaveLength(1);
  });

  it("records one failure per recipient", async () => {
    await deliver(bounced({ to: ["guest@example.com", "other@example.com"] }));

    expect(recorded()).toEqual([
      expect.objectContaining({ recipient: "guest@example.com" }),
      expect.objectContaining({ recipient: "other@example.com" }),
    ]);
  });
});

describe("Resend webhook — dashboard alerts", () => {
  const alerts = () =>
    computeDashboard([], [], recorded(), "Owner@example.com", "2026-12-26")
      .deliveryAlerts;

  const at = (time: string, data: object) => ({
    ...bounced(data),
    created_at: `2026-12-25T${time}:00.000Z`,
  });

  beforeEach(() => {
    db.rows.clear();
    db.failing = false;
    vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("shows one alert per address with its most recent failure, whatever the case or order of arrival", async () => {
    await deliver(at("12:00", { to: ["Guest@Example.com"], subject: "New" }), {
      id: "msg-new",
    });
    await deliver(at("11:00", { subject: "Old" }), { id: "msg-old" });

    expect(alerts()).toEqual([
      expect.objectContaining({
        recipient: "guest@example.com",
        subject: "New",
        isOwner: false,
      }),
    ]);
  });

  it("puts the owner's address first, then the most recent failure", async () => {
    await deliver(at("10:00", { to: ["OWNER@example.com"] }), { id: "msg-1" });
    await deliver(at("11:00", { to: ["early@example.com"] }), { id: "msg-2" });
    await deliver(at("12:00", { to: ["late@example.com"] }), { id: "msg-3" });

    expect(alerts().map((a) => [a.recipient, a.isOwner])).toEqual([
      ["owner@example.com", true],
      ["late@example.com", false],
      ["early@example.com", false],
    ]);
  });

  const removal = (time: string, email = "guest@example.com") => ({
    type: "suppression.removed",
    created_at: `2026-12-25T${time}:00.000Z`,
    data: {
      id: "suppression-1",
      email,
      origin: "complaint",
      source_id: "email-1",
      // When the address was suppressed, not when that was undone.
      created_at: "2026-12-25T10:00:05.000Z",
    },
  });

  it("clears every earlier failure of an address when its suppression is removed, whatever the case", async () => {
    await deliver(at("10:00", {}), { id: "msg-1" });
    await deliver(at("11:00", {}), { id: "msg-2" });
    await deliver(at("11:00", { to: ["other@example.com"] }), { id: "msg-3" });

    const response = await deliver(removal("12:00", "Guest@Example.com"), {
      id: "msg-4",
    });

    expect(response.status).toBe(200);
    expect(alerts().map((a) => a.recipient)).toEqual(["other@example.com"]);
  });

  it("keeps a failure that happened after the removal, although it was reported first", async () => {
    await deliver(at("11:00", { subject: "Before" }), { id: "msg-1" });
    await deliver(at("13:00", { subject: "After" }), { id: "msg-2" });

    await deliver(removal("12:00"), { id: "msg-3" });

    expect(recorded().map((failure) => failure.subject)).toEqual(["After"]);
  });

  it("answers with a server error when a removal could not be processed, and clears on the retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await deliver(at("11:00", {}), { id: "msg-1" });

    db.failing = true;
    expect((await deliver(removal("12:00"), { id: "msg-2" })).status).toBe(500);
    expect(alerts()).toHaveLength(1);

    db.failing = false;
    expect((await deliver(removal("12:00"), { id: "msg-2" })).status).toBe(200);
    expect(alerts()).toEqual([]);
  });
});
