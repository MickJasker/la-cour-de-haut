import { test, expect } from "@playwright/test";
import { authFile } from "./constants";

// These tests type the real owner password, and CI uploads traces as artifacts
// that anyone can download.
test.use({ trace: "off" });

test("unauthenticated visit to /admin redirects to /admin/login", async ({
  page,
}) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("invalid credentials show error and stay on login page", async ({
  page,
}) => {
  await page.goto("/admin/login");
  await page.fill('input[type="email"]', "wrong@example.com");
  await page.fill('input[type="password"]', "wrongpassword");
  await page.click('button[type="submit"]');
  await expect(page.locator('[role="alert"]')).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("valid credentials redirect to /admin", async ({ page }) => {
  const email = process.env.OWNER_EMAIL!;
  const password = process.env.OWNER_PASSWORD!;
  await page.goto("/admin/login");
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/admin$/);
});

test.describe("authenticated", () => {
  test.use({ storageState: authFile });

  test("/admin/login redirects to /admin when already authenticated", async ({
    page,
  }) => {
    await page.goto("/admin/login");
    await expect(page).toHaveURL(/\/admin$/);
  });
});

// The proxy only checks that a session cookie exists, so each page has to
// verify the session itself.
for (const path of ["/admin/reviews", "/admin/reviews/any-id/edit"]) {
  test(`an invalid session cookie on ${path} redirects to login`, async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      {
        name: "better-auth.session_token",
        value: "not-a-session",
        url: baseURL,
      },
    ]);
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login/);
  });
}
