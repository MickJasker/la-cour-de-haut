import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { initialFormState } from "@tanstack/react-form-nextjs";

const { resendSend, waitUntil } = vi.hoisted(() => ({
  resendSend: vi.fn(),
  waitUntil: vi.fn<(promise: Promise<unknown>) => void>(),
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: resendSend };
  },
}));
vi.mock("@vercel/functions", () => ({ waitUntil }));
vi.mock("@/db", () => ({
  getDb: () => ({ insert: () => ({ values: async () => undefined }) }),
}));
vi.mock("@/lib/booking/availability", () => ({
  isRangeAvailable: async () => true,
  getBookedDays: async () => [],
}));
vi.mock("@/lib/settings/settings", () => ({
  getSettings: async () => ({ price_per_night: 100 }),
  securityDepositAmount: () => 0,
}));
vi.mock("@/i18n/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

import { submitBookingAction } from "./action";

/** Submits a request for 2 guests at €100 and returns the email's table rows. */
async function ownerEmailRows(from: string, to: string) {
  const form = new FormData();
  const fields = {
    _locale: "en",
    name: "Anna Schmidt",
    email: "anna@example.com",
    phone: "+4930123456",
    address: "Hauptstr. 1",
    postalCode: "10115",
    city: "Berlin",
    country: "DE",
    iban: "",
    guestCount: "2",
    "stayDates.from": from,
    "stayDates.to": to,
  };
  for (const [name, value] of Object.entries(fields)) form.set(name, value);

  expect(await submitBookingAction(initialFormState, form)).toMatchObject({
    success: true,
  });
  await Promise.all(waitUntil.mock.calls.map(([promise]) => promise));

  const { html } = resendSend.mock.calls[0]![0];
  const doc = new DOMParser().parseFromString(html, "text/html");
  return Object.fromEntries(
    [...doc.querySelectorAll("tr")].map((tr) => [
      tr.querySelector("th")?.textContent,
      tr.querySelector("td")?.textContent?.replace(/\s/g, " "),
    ]),
  );
}

describe("submitBookingAction — price in the owner email", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resendSend.mockResolvedValue({ data: { id: "email-1" }, error: null });
    vi.stubEnv("CLOUDFLARE_TURNSTILE_SECRET_KEY", undefined);
    vi.stubEnv("E2E_TESTING", undefined);
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("OWNER_EMAIL", "owner@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("shows the discounted total and the discount for 7 nights", async () => {
    expect(await ownerEmailRows("2099-09-01", "2099-09-08")).toMatchObject({
      Nachten: "7",
      "10% korting (7+ nachten)": "−€ 70,00",
      Toeristenbelasting: "€ 34,65",
      Totaalprijs: "€ 664,65",
    });
  });

  it("has no discount line below 7 nights", async () => {
    const rows = await ownerEmailRows("2099-09-01", "2099-09-07");

    expect(rows).toMatchObject({ Nachten: "6", Totaalprijs: "€ 633,00" });
    expect(rows).not.toHaveProperty("10% korting (7+ nachten)");
  });
});
