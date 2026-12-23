import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { initialFormState } from "@tanstack/react-form-nextjs";

const { resendSend, insertValues, waitUntil } = vi.hoisted(() => ({
  resendSend: vi.fn(),
  insertValues: vi.fn(),
  waitUntil: vi.fn<(promise: Promise<unknown>) => void>(),
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: resendSend };
  },
}));
vi.mock("@vercel/functions", () => ({ waitUntil }));
vi.mock("@/db", () => ({
  getDb: () => ({ insert: () => ({ values: insertValues }) }),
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

function bookingForm() {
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
    "stayDates.from": "2099-09-01",
    "stayDates.to": "2099-09-07",
  };
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** Submits a request and waits for the background notification to settle. */
async function submit() {
  const result = await submitBookingAction(initialFormState, bookingForm());
  await Promise.all(waitUntil.mock.calls.map(([promise]) => promise));
  return result;
}

describe("submitBookingAction — owner notification", () => {
  const consoleError = vi.spyOn(console, "error");

  beforeEach(() => {
    vi.clearAllMocks();
    consoleError.mockImplementation(() => {});
    resendSend.mockResolvedValue({ data: { id: "email-1" }, error: null });
    vi.stubEnv("CLOUDFLARE_TURNSTILE_SECRET_KEY", undefined);
    vi.stubEnv("E2E_TESTING", undefined);
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("OWNER_EMAIL", "owner@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("emails the owner, with replies going to the guest", async () => {
    expect(await submit()).toMatchObject({ success: true });

    expect(resendSend).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        to: "owner@example.com",
        replyTo: "anna@example.com",
        subject: "Nieuwe boekingsaanvraag van Anna Schmidt",
      }),
    );
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("logs a rejected notification and still accepts the request", async () => {
    resendSend.mockResolvedValue({
      data: null,
      error: {
        name: "validation_error",
        message: "The domain is not verified",
        statusCode: 403,
      },
    });

    expect(await submit()).toMatchObject({ success: true });

    expect(insertValues).toHaveBeenCalledOnce();
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        message: expect.stringContaining("The domain is not verified"),
      }),
    );
  });

  it.each(["RESEND_API_KEY", "OWNER_EMAIL"])(
    "skips the notification quietly when %s is missing",
    async (name) => {
      vi.stubEnv(name, undefined);

      expect(await submit()).toMatchObject({ success: true });

      expect(insertValues).toHaveBeenCalledOnce();
      expect(resendSend).not.toHaveBeenCalled();
      expect(consoleError).not.toHaveBeenCalled();
    },
  );
});
