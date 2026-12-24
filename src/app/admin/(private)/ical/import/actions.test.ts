import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Mock } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@tanstack/react-form-nextjs", () => ({
  createServerValidate: () => async () => ({
    name: "Airbnb",
    url: "https://example.com/calendar.ics",
    enabled: true,
  }),
  formOptions: (options: unknown) => options,
  initialFormState: {},
  ServerValidateError: class extends Error {},
}));
vi.mock("drizzle-orm", () => ({ eq: vi.fn() }));
vi.mock("@/db", () => ({ getDb: vi.fn() }));
vi.mock("@/db/schema", () => ({ icalSource: {} }));
vi.mock("@/lib/auth/session", () => ({ verifySession: vi.fn() }));

import { revalidatePath, updateTag } from "next/cache";
import { getDb } from "@/db";
import {
  addSourceAction,
  deleteSourceAction,
  toggleSourceAction,
  forceRefreshSourceAction,
  updateSourceAction,
} from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  const where = vi.fn().mockResolvedValue([{ url: "https://example.com/old" }]);
  (getDb as Mock).mockReturnValue({
    insert: () => ({ values: vi.fn() }),
    select: () => ({ from: () => ({ where }) }),
    update: () => ({ set: () => ({ where }) }),
    delete: () => ({ where }),
  });
});

describe.each([
  ["addSourceAction", () => addSourceAction(null, new FormData())],
  [
    "updateSourceAction",
    () => updateSourceAction("src-1", null, new FormData()),
  ],
  ["toggleSourceAction", () => toggleSourceAction("src-1", false)],
  ["deleteSourceAction", () => deleteSourceAction("src-1")],
  ["forceRefreshSourceAction", () => forceRefreshSourceAction("src-1")],
] as const)("%s", (_name, run) => {
  it("refreshes the iCal import page and nothing else", async () => {
    await run();

    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      ["/admin/ical/import"],
    ]);
  });

  it("invalidates the cached booking calendar", async () => {
    await run();

    expect(updateTag).toHaveBeenCalledExactlyOnceWith("availability");
  });
});
