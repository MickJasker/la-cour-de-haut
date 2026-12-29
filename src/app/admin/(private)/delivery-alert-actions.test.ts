// @vitest-environment node
import { inspect } from "node:util";
import { NeonDbError } from "@neondatabase/serverless";
import { DrizzleQueryError } from "drizzle-orm";
import { expect, it, vi } from "vitest";

const where = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ verifySession: vi.fn() }));
vi.mock("@/db", () => ({ getDb: () => ({ delete: () => ({ where }) }) }));

import { dismissDeliveryAlertAction } from "./delivery-alert-actions";

it("throws a database failure without the address", async () => {
  const recipient = "guest@example.com";
  const cause = new NeonDbError(`invalid input: ${recipient}`);
  cause.code = "22P02";
  where.mockRejectedValue(
    new DrizzleQueryError("delete from ...", [recipient], cause),
  );

  const error: unknown = await dismissDeliveryAlertAction(recipient).catch(
    (err: unknown) => err,
  );

  expect(error).toBeInstanceOf(Error);
  const shown = inspect(error, { depth: null, showHidden: true });
  expect(shown).toContain("NeonDbError 22P02");
  expect(shown).not.toContain(recipient);
});
