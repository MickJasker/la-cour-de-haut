import { describe, it, expect } from "vitest";
import { createBookingFormSchema, paymentScheduleRows } from "./shared";
import { computePaymentSchedule } from "@/lib/booking/payment-schedule";

// Identity translator: error messages come back as their i18n keys, so a test
// can assert exactly which field failed without depending on copy.
const t = (key: string) => key;

const isoInDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const validBooking = {
  name: "Test Guest",
  email: "guest@example.com",
  phone: "+33612345678",
  guestCount: "2" as const,
  stayDates: { from: isoInDays(10), to: isoInDays(14) },
  address: "1 Rue de Test",
  postalCode: "14000",
  city: "Caen",
  country: "FR",
  iban: "",
};

describe("createBookingFormSchema — phone", () => {
  const schema = createBookingFormSchema(t);

  it("accepts a valid E.164 phone number", () => {
    expect(schema.safeParse(validBooking).success).toBe(true);
  });

  it("rejects an empty phone number with the 'required' message", () => {
    // Consistency with the other required fields: empty → required, not "invalid".
    const result = schema.safeParse({ ...validBooking, phone: "" });
    expect(result.success).toBe(false);
    const phoneIssue = result.error?.issues.find((i) => i.path[0] === "phone");
    expect(phoneIssue?.message).toBe("fieldErrors.required");
  });

  it("rejects a malformed phone number with the 'invalid' message", () => {
    const result = schema.safeParse({ ...validBooking, phone: "+33123" });
    expect(result.success).toBe(false);
    const phoneIssue = result.error?.issues.find((i) => i.path[0] === "phone");
    expect(phoneIssue?.message).toBe("fieldErrors.phone");
  });
});

describe("createBookingFormSchema — iban", () => {
  const schema = createBookingFormSchema(t, { requireIban: true });

  it("accepts a valid IBAN", () => {
    const result = schema.safeParse({
      ...validBooking,
      iban: "NL91ABNA0417164300",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a valid IBAN typed with spaces", () => {
    const result = schema.safeParse({
      ...validBooking,
      iban: "NL91 ABNA 0417 1643 00",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an empty IBAN with the 'required' message", () => {
    const result = schema.safeParse({ ...validBooking, iban: "" });
    expect(result.success).toBe(false);
    const ibanIssue = result.error?.issues.find((i) => i.path[0] === "iban");
    expect(ibanIssue?.message).toBe("fieldErrors.required");
  });

  it("rejects a malformed IBAN with the 'invalid' message", () => {
    const result = schema.safeParse({
      ...validBooking,
      iban: "NL00ABNA0417164300",
    });
    expect(result.success).toBe(false);
    const ibanIssue = result.error?.issues.find((i) => i.path[0] === "iban");
    expect(ibanIssue?.message).toBe("fieldErrors.iban");
  });

  it("does not require iban when requireIban is false", () => {
    // The schema requires the `iban` key to be present (an empty string is
    // fine) — the form always submits it via a hidden input when the visible
    // field isn't rendered (see book-form.tsx), so the key is never actually
    // missing from real submissions.
    const laxSchema = createBookingFormSchema(t);
    const result = laxSchema.safeParse(validBooking);
    expect(result.success).toBe(true);
  });
});

describe("paymentScheduleRows", () => {
  const SETTINGS = {
    depositPercentage: 50,
    depositDeadlineDays: 3,
    balanceDueDaysBeforeArrival: 7,
  };

  it("splits into a deposit row and a balance+borg row for a normal stay", () => {
    // confirm + 3 = 2026-07-10; arrival − 7 = 2026-07-24 → two steps.
    const schedule = computePaymentSchedule(
      1000,
      200,
      "2026-07-07",
      "2026-07-31",
      SETTINGS,
    );
    const rows = paymentScheduleRows(schedule, SETTINGS, 200);

    expect(rows).toEqual([
      { kind: "deposit", amount: 500, percentage: 50, dueWithinDays: 3 },
      {
        kind: "balance",
        amount: 700, // remaining 500 + 200 borg
        deadline: "2026-07-24",
        dueDaysBeforeArrival: 7,
        includesBorg: true,
      },
    ]);
  });

  it("collapses to a single total row on short notice", () => {
    // arrival − 7 = 2026-07-10 = confirm + 3 → collapse.
    const schedule = computePaymentSchedule(
      1000,
      200,
      "2026-07-07",
      "2026-07-17",
      SETTINGS,
    );
    const rows = paymentScheduleRows(schedule, SETTINGS, 200);

    expect(rows).toEqual([{ kind: "total", amount: 1200, includesBorg: true }]);
  });

  it("marks rows as borg-free when the security deposit is zero", () => {
    const split = paymentScheduleRows(
      computePaymentSchedule(1000, 0, "2026-07-07", "2026-07-31", SETTINGS),
      SETTINGS,
      0,
    );
    expect(split[1]).toMatchObject({ kind: "balance", includesBorg: false });

    const collapsed = paymentScheduleRows(
      computePaymentSchedule(1000, 0, "2026-07-07", "2026-07-17", SETTINGS),
      SETTINGS,
      0,
    );
    expect(collapsed[0]).toMatchObject({ kind: "total", includesBorg: false });
  });

  it("reflects non-default settings in the deposit row copy inputs", () => {
    const settings = {
      depositPercentage: 30,
      depositDeadlineDays: 5,
      balanceDueDaysBeforeArrival: 14,
    };
    const schedule = computePaymentSchedule(
      2000,
      300,
      "2026-07-07",
      "2026-09-01",
      settings,
    );
    const rows = paymentScheduleRows(schedule, settings, 300);

    expect(rows[0]).toEqual({
      kind: "deposit",
      amount: 600, // 30% of 2000
      percentage: 30,
      dueWithinDays: 5,
    });
    expect(rows[1]).toMatchObject({
      kind: "balance",
      dueDaysBeforeArrival: 14,
    });
  });
});
