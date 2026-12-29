import { test, expect, type APIRequestContext } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import { authFile, WEBHOOK_SECRET } from "./constants";
import { signWebhook } from "./webhook-signature";

test.use({ storageState: authFile });

async function clearBookings() {
  const sql = neon(process.env.DATABASE_URL!);
  await sql`TRUNCATE booking_request`;
}

test.describe("dashboard", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeEach(async () => {
    await clearBookings();
  });

  test("shows all-clear state when no actions are pending", async ({
    page,
  }) => {
    await page.goto("/admin");
    await expect(page.getByText("Alles in orde")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Openstaande acties" }),
    ).not.toBeVisible();
  });

  test("shows new request in openstaande acties", async ({ page }) => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`
      INSERT INTO booking_request (id, name, email, guest_count, locale, start_date, end_date, status, created_at, shown_price_at_booking, address, postal_code, city, country)
      VALUES ('dash-req-1', 'Emma Leclerc', 'emma@example.com', 3, 'fr', '2028-07-01', '2028-07-08', 'requested', now(), 0, 'Teststraat 1', '1234 AB', 'Testdorp', 'NL')
    `;

    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Openstaande acties" }),
    ).toBeVisible();
    await expect(page.getByText("Emma Leclerc")).toBeVisible();
    await expect(page.getByText("Nieuw verzoek")).toBeVisible();
    await expect(page.getByText("Alles in orde")).not.toBeVisible();
  });

  test("shows overdue payment in openstaande acties", async ({ page }) => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`
      INSERT INTO booking_request (id, name, email, guest_count, locale, start_date, end_date, status, confirmed_at, payment_deadline, created_at, shown_price_at_booking, address, postal_code, city, country)
      VALUES (
        'dash-hold-expired',
        'Lars Janssen',
        'lars@example.com',
        2, 'nl',
        '2028-08-01', '2028-08-08',
        'on_hold',
        now() - interval '10 days',
        (now() - interval '3 days')::date,
        now() - interval '10 days',
        0, 'Teststraat 1', '1234 AB', 'Testdorp', 'NL'
      )
    `;

    await page.goto("/admin");
    await expect(page.getByText("Lars Janssen")).toBeVisible();
    await expect(page.getByText("Betaling verlopen")).toBeVisible();
  });

  test("shows approaching deadline in openstaande acties", async ({ page }) => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`
      INSERT INTO booking_request (id, name, email, guest_count, locale, start_date, end_date, status, confirmed_at, payment_deadline, created_at, shown_price_at_booking, address, postal_code, city, country)
      VALUES (
        'dash-hold-soon',
        'Ingrid Svensson',
        'ingrid@example.com',
        2, 'nl',
        '2028-09-01', '2028-09-08',
        'on_hold',
        now(),
        (now() + interval '2 days')::date,
        now(),
        0, 'Teststraat 1', '1234 AB', 'Testdorp', 'NL'
      )
    `;

    await page.goto("/admin");
    await expect(page.getByText("Ingrid Svensson")).toBeVisible();
    await expect(page.getByText("Betaling nadert")).toBeVisible();
  });

  test("shows upcoming confirmed stay in aankomende verblijven", async ({
    page,
  }) => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`
      INSERT INTO booking_request (id, name, email, guest_count, locale, start_date, end_date, status, created_at, shown_price_at_booking, address, postal_code, city, country)
      VALUES ('dash-conf-1', 'Kenji Watanabe', 'kenji@example.com', 2, 'en', '2028-10-01', '2028-10-08', 'confirmed', now(), 0, 'Teststraat 1', '1234 AB', 'Testdorp', 'NL')
    `;

    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Aankomende verblijven" }),
    ).toBeVisible();
    await expect(page.getByText("Kenji Watanabe")).toBeVisible();
    await expect(page.getByText("Alles in orde")).toBeVisible();
  });

  test("shows an iCal interval as an upcoming external stay", async ({
    page,
  }) => {
    const sql = neon(process.env.DATABASE_URL!);
    const futureStart = "2028-12-01";
    const futureEnd = "2028-12-08";
    // Marked as just synced: a refresh of this fake URL fails, and that error
    // would hide the all-clear state from the other tests.
    await sql`
      INSERT INTO ical_source (id, name, url, enabled, cached_intervals, last_synced_at, created_at, updated_at)
      VALUES (
        'dash-ical-1',
        'Airbnb',
        'https://example.com/ical.ics',
        true,
        ${JSON.stringify([{ start: futureStart, end: futureEnd }])}::jsonb,
        now(), now(), now()
      )
      ON CONFLICT (id) DO UPDATE
        SET cached_intervals = EXCLUDED.cached_intervals,
            last_synced_at = EXCLUDED.last_synced_at
    `;

    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Aankomende verblijven" }),
    ).toBeVisible();
    const airbnbRow = page
      .locator("div")
      .filter({ hasText: /^Airbnb/ })
      .first();
    await expect(airbnbRow).toBeVisible();
    await expect(airbnbRow.getByText("extern")).toBeVisible();
  });

  test("clicking a new request action navigates to the bookings inbox", async ({
    page,
  }) => {
    const sql = neon(process.env.DATABASE_URL!);
    await sql`
      INSERT INTO booking_request (id, name, email, guest_count, locale, start_date, end_date, status, created_at, shown_price_at_booking, address, postal_code, city, country)
      VALUES ('dash-req-nav', 'Nav Test Guest', 'nav@example.com', 1, 'nl', '2028-11-01', '2028-11-07', 'requested', now(), 0, 'Teststraat 1', '1234 AB', 'Testdorp', 'NL')
    `;

    await page.goto("/admin");
    await page.getByText("Nav Test Guest").click();
    await expect(page).toHaveURL(/\/admin\/bookings/);
  });

  test.describe("delivery alerts", () => {
    const MESSAGE_PREFIX = "dash-delivery-";

    async function sendEvent(
      request: APIRequestContext,
      messageId: string,
      event: object,
    ) {
      const body = JSON.stringify(event);
      const response = await request.post("/api/webhooks/resend", {
        headers: signWebhook(WEBHOOK_SECRET, messageId, body),
        data: body,
      });
      expect(response.status()).toBe(200);
    }

    async function reportFailure(
      request: APIRequestContext,
      id: string,
      { to, subject, at }: { to: string; subject: string; at: string },
    ) {
      const messageId = `${MESSAGE_PREFIX}${id}`;
      await sendEvent(request, messageId, {
        type: "email.bounced",
        created_at: at,
        data: {
          email_id: messageId,
          message_id: `<${messageId}@example.com>`,
          created_at: at,
          from: "noreply@example.com",
          to: [to],
          subject,
          bounce: {
            message: "Rejected",
            type: "Permanent",
            subType: "General",
          },
        },
      });
    }

    test.afterEach(async () => {
      const sql = neon(process.env.DATABASE_URL!);
      await sql`DELETE FROM email_delivery_failure WHERE message_id LIKE ${`${MESSAGE_PREFIX}%`}`;
    });

    test("a failed email replaces the all-clear state with one alert per address", async ({
      page,
      request,
    }) => {
      await page.goto("/admin");
      await expect(page.getByText("Alles in orde")).toBeVisible();

      const latest = {
        to: "Guest@example.com",
        subject: "Uw betaalgegevens",
        at: "2026-12-25T13:05:00.000Z",
      };
      await reportFailure(request, "guest-2", latest);
      await reportFailure(request, "guest-2", latest);
      await reportFailure(request, "guest-1", {
        to: "guest@example.com",
        subject: "Ouder bericht",
        at: "2026-12-25T09:00:00.000Z",
      });

      await page.reload();
      const alert = page
        .getByRole("alert")
        .filter({ hasText: "guest@example.com" });
      await expect(alert).toHaveCount(1);
      await expect(alert).toContainText("Uw betaalgegevens");
      await expect(alert).toContainText("25 dec 2026, 14:05");
      await expect(alert).toContainText("geweigerd");
      await expect(page.getByText("Alles in orde")).not.toBeVisible();

      await alert.getByRole("link", { name: "Bekijk boekingen" }).click();
      await expect(page).toHaveURL(/\/admin\/bookings/);
    });

    test("a failure for the owner's address comes first and warns about missed notifications", async ({
      page,
      request,
    }) => {
      await reportFailure(request, "owner", {
        to: process.env.OWNER_EMAIL!,
        subject: "Nieuwe boekingsaanvraag van Emma Leclerc",
        at: "2026-12-25T09:00:00.000Z",
      });
      await reportFailure(request, "guest", {
        to: "guest@example.com",
        subject: "Uw betaalgegevens",
        at: "2026-12-25T13:05:00.000Z",
      });

      await page.goto("/admin");
      const alerts = page
        .getByRole("alert")
        .filter({ hasText: "niet afgeleverd" });
      await expect(alerts).toHaveCount(2);
      await expect(alerts.first()).toContainText(
        "Meldingen van nieuwe boekingsaanvragen komen mogelijk niet aan",
      );
      await expect(alerts.last()).toContainText("guest@example.com");
      await expect(alerts.last()).not.toContainText("Meldingen van nieuwe");
    });

    test("dismissing an alert clears every failure for that address only", async ({
      page,
      request,
    }) => {
      await reportFailure(request, "guest-1", {
        to: "Guest@example.com",
        subject: "Ouder bericht",
        at: "2026-12-25T09:00:00.000Z",
      });
      await reportFailure(request, "guest-2", {
        to: "guest@example.com",
        subject: "Uw betaalgegevens",
        at: "2026-12-25T13:05:00.000Z",
      });
      await reportFailure(request, "other", {
        to: "other@example.com",
        subject: "Uw reservering",
        at: "2026-12-25T10:00:00.000Z",
      });

      await page.goto("/admin");
      const guestAlert = page
        .getByRole("alert")
        .filter({ hasText: "guest@example.com" });
      const otherAlert = page
        .getByRole("alert")
        .filter({ hasText: "other@example.com" });

      await guestAlert
        .getByRole("button", { name: "Markeer als afgehandeld" })
        .click();
      await expect(guestAlert).toHaveCount(0);
      await expect(otherAlert).toBeVisible();
      await expect(page.getByText("Alles in orde")).not.toBeVisible();

      await otherAlert
        .getByRole("button", { name: "Markeer als afgehandeld" })
        .click();
      await expect(page.getByText("Alles in orde")).toBeVisible();

      await page.reload();
      await expect(page.getByText("Alles in orde")).toBeVisible();
    });

    test("removing a suppression clears the alert for that address", async ({
      page,
      request,
    }) => {
      await reportFailure(request, "guest", {
        to: "guest@example.com",
        subject: "Uw betaalgegevens",
        at: "2026-12-25T13:05:00.000Z",
      });
      await page.goto("/admin");
      await expect(
        page.getByRole("alert").filter({ hasText: "guest@example.com" }),
      ).toBeVisible();

      await sendEvent(request, `${MESSAGE_PREFIX}removal`, {
        type: "suppression.removed",
        created_at: "2026-12-25T14:00:00.000Z",
        data: {
          id: "dash-suppression",
          email: "Guest@Example.com",
          origin: "bounce",
          source_id: null,
          created_at: "2026-12-25T13:05:00.000Z",
        },
      });

      await page.reload();
      await expect(page.getByText("Alles in orde")).toBeVisible();
    });
  });
});
