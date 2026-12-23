import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockSend = vi.fn();
const MockResend = vi.fn().mockImplementation(function (this: {
  emails: { send: typeof mockSend };
}) {
  this.emails = { send: mockSend };
});

vi.mock("resend", () => ({ Resend: MockResend }));

const { sendEmail } = await import("./email");

const message = {
  to: "anna@example.com",
  subject: "Hello",
  html: "<p>Hi</p>",
};

describe("sendEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSend.mockResolvedValue({ data: { id: "email-1" }, error: null });
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM", "stay@example.com");
    vi.stubEnv("E2E_TESTING", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("delivers the message from the configured sender", async () => {
    await sendEmail({ ...message, replyTo: "guest@example.com" });

    expect(MockResend).toHaveBeenCalledWith("re_test_key");
    expect(mockSend).toHaveBeenCalledExactlyOnceWith({
      ...message,
      replyTo: "guest@example.com",
      from: "stay@example.com",
    });
  });

  it("throws when Resend resolves with an error", async () => {
    mockSend.mockResolvedValue({
      data: null,
      error: {
        name: "validation_error",
        message: "The domain is not verified",
        statusCode: 403,
      },
    });

    await expect(sendEmail(message)).rejects.toThrow(
      /validation_error.*The domain is not verified/,
    );
  });

  it("throws when the API key is missing", async () => {
    vi.stubEnv("RESEND_API_KEY", undefined);

    await expect(sendEmail(message)).rejects.toThrow(/RESEND_API_KEY/);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("sends nothing under E2E_TESTING, even without a key", async () => {
    vi.stubEnv("E2E_TESTING", "1");
    vi.stubEnv("RESEND_API_KEY", undefined);

    await expect(sendEmail(message)).resolves.toBeUndefined();
    expect(MockResend).not.toHaveBeenCalled();
  });
});
