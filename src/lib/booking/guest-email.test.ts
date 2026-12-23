import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendBalanceReceivedEmail } from "./balance-received-email";
import { sendBankTransferEmail } from "./bank-transfer-email";
import { sendCancellationEmail } from "./cancellation-email";
import { sendDeclineEmail } from "./decline-email";
import { sendDepositReceivedEmail } from "./deposit-received-email";

type GuestEmail =
  | ({ type: "bank_transfer" } & Parameters<typeof sendBankTransferEmail>[0])
  | ({ type: "deposit_received" } & Parameters<
      typeof sendDepositReceivedEmail
    >[0])
  | ({ type: "balance_received" } & Parameters<
      typeof sendBalanceReceivedEmail
    >[0])
  | ({ type: "cancellation" } & Parameters<typeof sendCancellationEmail>[0])
  | ({ type: "decline" } & Parameters<typeof sendDeclineEmail>[0]);

function sendGuestEmail(email: GuestEmail): Promise<void> {
  switch (email.type) {
    case "bank_transfer":
      return sendBankTransferEmail(email);
    case "deposit_received":
      return sendDepositReceivedEmail(email);
    case "balance_received":
      return sendBalanceReceivedEmail(email);
    case "cancellation":
      return sendCancellationEmail(email);
    case "decline":
      return sendDeclineEmail(email);
  }
}

const { resendSend } = vi.hoisted(() => ({ resendSend: vi.fn() }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: resendSend };
  },
}));

const stay = {
  guest: { name: "Anna Schmidt", email: "anna@example.com" },
  startDate: "2027-09-01",
  endDate: "2027-09-08",
  locale: "en",
};
const bankDetails = {
  iban: "NL91ABNA0417164300",
  bankName: "Test Bank",
  accountHolder: "J. Jansen",
};
const bankTransfer = {
  ...stay,
  type: "bank_transfer" as const,
  guestCount: 2,
  bankDetails,
};
const discounted = { nights: 7, discount: 123.4, totalPrice: 2110.6 };
const undiscounted = { nights: 7, discount: 0, totalPrice: 2234 };

const emails: Record<string, GuestEmail> = {
  "bank transfer, two-stage, with security deposit": {
    ...bankTransfer,
    price: discounted,
    schedule: {
      collapsed: false,
      depositAmount: 1055.3,
      depositDeadline: "2027-08-10",
      balanceAmount: 1255.3,
      balanceDeadline: "2027-08-25",
    },
    securityDeposit: 200,
  },
  "bank transfer, two-stage, without security deposit": {
    ...bankTransfer,
    price: undiscounted,
    schedule: {
      collapsed: false,
      depositAmount: 1117,
      depositDeadline: "2027-08-10",
      balanceAmount: 1117,
      balanceDeadline: "2027-08-25",
    },
    securityDeposit: 0,
  },
  "bank transfer, collapsed, with security deposit": {
    ...bankTransfer,
    price: discounted,
    schedule: { collapsed: true, totalAmount: 2310.6, deadline: "2027-08-28" },
    securityDeposit: 200,
  },
  "bank transfer, collapsed, without security deposit": {
    ...bankTransfer,
    price: undiscounted,
    schedule: { collapsed: true, totalAmount: 2234, deadline: "2027-08-28" },
    securityDeposit: 0,
  },
  "deposit received, with security deposit": {
    ...stay,
    type: "deposit_received",
    schedule: { balanceAmount: 1255.3, balanceDeadline: "2027-08-25" },
    securityDeposit: 200,
    bankDetails,
  },
  "deposit received, without security deposit": {
    ...stay,
    type: "deposit_received",
    schedule: { balanceAmount: 1117, balanceDeadline: "2027-08-25" },
    securityDeposit: 0,
    bankDetails,
  },
  "balance received, with security deposit": {
    ...stay,
    type: "balance_received",
    totalPaid: 2310.6,
    securityDeposit: 200,
  },
  "balance received, without security deposit": {
    ...stay,
    type: "balance_received",
    totalPaid: 2234,
    securityDeposit: 0,
  },
  cancellation: { ...stay, type: "cancellation" },
  decline: { ...stay, type: "decline" },
};

/** The message handed to Resend, the last point before it leaves the app. */
async function deliver(
  email: GuestEmail,
): Promise<{ to: string; subject: string; html: string }> {
  resendSend.mockClear();
  await sendGuestEmail(email);
  expect(resendSend).toHaveBeenCalledOnce();
  return resendSend.mock.calls[0]![0];
}

beforeEach(() => {
  resendSend.mockResolvedValue({ data: { id: "email-1" }, error: null });
  vi.stubEnv("E2E_TESTING", undefined);
  vi.stubEnv("RESEND_API_KEY", "re_test_key");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(Object.entries(emails))("guest email: %s", (_name, email) => {
  it.each(["nl", "en", "fr", "de"])("renders in %s", async (locale) => {
    const { to, subject, html } = await deliver({ ...email, locale });

    expect(to).toBe("anna@example.com");
    expect(`${subject}\n${html}`).toMatchSnapshot();
  });

  it("falls back to English for an unknown locale", async () => {
    const unknown = await deliver({ ...email, locale: "xx" });
    const english = await deliver({ ...email, locale: "en" });

    expect(unknown).toEqual(english);
  });

  it("escapes the guest name", async () => {
    const { html } = await deliver({
      ...email,
      guest: { ...email.guest, name: `<b>"Tom" & 'Jo'</b>` },
    });

    expect(html).toContain(
      "Dear &lt;b&gt;&quot;Tom&quot; &amp; &#39;Jo&#39;&lt;/b&gt;,",
    );
    expect(html).not.toContain("<b>");
  });
});

describe("guest emails with payment instructions", () => {
  it.each([
    "bank transfer, two-stage, with security deposit",
    "bank transfer, collapsed, with security deposit",
    "deposit received, with security deposit",
  ])("escapes the bank details: %s", async (name) => {
    const { html } = await deliver({
      ...emails[name]!,
      bankDetails: {
        iban: "<i>1</i>",
        bankName: "Crédit & Co",
        accountHolder: `"O'Neil"`,
      },
    } as GuestEmail);

    expect(html).toContain("&lt;i&gt;1&lt;/i&gt;");
    expect(html).toContain("Crédit &amp; Co");
    expect(html).toContain("&quot;O&#39;Neil&quot;");
    expect(html).not.toContain("<i>");
  });

  it("links the terms on the configured app URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://example.com");

    const { html } = await deliver({
      ...emails["deposit received, with security deposit"]!,
      locale: "nl",
    });

    expect(html).toContain(`href="https://example.com/nl/terms"`);
  });
});

describe("guest emails that end a booking", () => {
  it.each(["cancellation", "decline"])(
    "%s never mentions refunds, amounts or bank details",
    async (name) => {
      const { html } = await deliver(emails[name]!);

      expect(html).not.toMatch(/refund|iban|bank|€|deposit|borg|caution/i);
    },
  );
});
