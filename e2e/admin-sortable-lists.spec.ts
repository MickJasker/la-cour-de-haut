import { test, expect, type Locator, type Page } from "@playwright/test";
import { neon } from "@neondatabase/serverless";

const IMAGE_URL = "https://picsum.photos/seed/sortable-test/800/600";
const IDS = ["sortable-a", "sortable-b", "sortable-c"] as const;
const [A, B, C] = IDS;

const sql = () => neon(process.env.DATABASE_URL!);

const LISTS = [
  {
    name: "POI list",
    path: "/admin/pois",
    rowPrefix: "poi-row-",
    clear: () => sql()`TRUNCATE poi`,
    seed: (id: string, sortOrder: number) => sql()`
      INSERT INTO poi (id, slug, title, body, image_url, sort_order, published, created_at)
      VALUES (${id}, ${id}, ${JSON.stringify({ nl: id })}::jsonb, '{"nl":"Test"}'::jsonb, ${IMAGE_URL}, ${sortOrder}, false, now())
    `,
  },
  {
    name: "gallery list",
    path: "/admin/gallery",
    rowPrefix: "gallery-row-",
    clear: () => sql()`TRUNCATE gallery_image`,
    seed: (id: string, sortOrder: number) => sql()`
      INSERT INTO gallery_image (id, image_url, sort_order, published, created_at)
      VALUES (${id}, ${IMAGE_URL}, ${sortOrder}, false, now())
    `,
  },
  {
    name: "review list",
    path: "/admin/reviews",
    rowPrefix: "review-row-",
    clear: () => sql()`TRUNCATE review`,
    seed: (id: string, sortOrder: number) => sql()`
      INSERT INTO review (id, author_name, rating, review_date, source, original_locale, original_body, body, body_source, published, sort_order, created_at)
      VALUES (${id}, ${id}, 5, '2024-06-01', 'airbnb', 'nl', 'Mooi', '{"nl":"Mooi"}'::jsonb, '{"nl":"human"}'::jsonb, false, ${sortOrder}, now())
    `,
  },
];

const handle = (row: Locator) =>
  row.getByRole("button", { name: /slepen om te herordenen/i });

// dnd-kit renders its live region only after mounting, so it marks hydration.
const waitForHydration = (page: Page) =>
  expect(page.locator("[id^='DndLiveRegion']")).toBeAttached();

async function moveDownWithMouse(page: Page, row: Locator, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  await handle(row).scrollIntoViewIfNeeded();
  const from = (await handle(row).boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // dnd-kit only follows gradual pointer movement.
  await page.mouse.move(from.x + from.width / 2, to.y + to.height / 2, {
    steps: 20,
  });
  await page.mouse.up();
}

async function moveDownWithKeyboard(page: Page, row: Locator) {
  await handle(row).focus();
  await page.keyboard.press("Space");
  await expect(handle(row)).toHaveAttribute("aria-pressed", "true");
  const status = page.getByRole("status").filter({ hasText: "sortable-" });
  await expect(status).toContainText(A);
  // dnd-kit ignores arrow keys for a few milliseconds after pick-up.
  await expect(async () => {
    await page.keyboard.press("ArrowDown");
    await expect(status).toContainText(B, { timeout: 1000 });
  }).toPass();
  await page.keyboard.press("Space");
}

const isServerAction = (request: {
  method(): string;
  headers(): Record<string, string>;
}) => request.method() === "POST" && "next-action" in request.headers();

for (const list of LISTS) {
  test.describe(`sortable ${list.name}`, () => {
    test.use({ storageState: "e2e/.auth/owner.json" });

    test.beforeEach(async ({ page }) => {
      await list.clear();
      for (const [index, id] of IDS.entries())
        await list.seed(id, (index + 1) * 10);
      await page.goto(list.path);
      await waitForHydration(page);
    });
    test.afterEach(async () => {
      await list.clear();
    });

    const row = (page: Page, id: string) =>
      page.getByTestId(`${list.rowPrefix}${id}`);

    async function expectOrder(page: Page, ids: string[]) {
      await expect
        .poll(() =>
          page
            .locator(`[data-testid^='${list.rowPrefix}']`)
            .evaluateAll((rows) =>
              rows.map((el) => el.getAttribute("data-testid")),
            ),
        )
        .toEqual(ids.map((id) => `${list.rowPrefix}${id}`));
    }

    for (const input of ["mouse", "keyboard"] as const) {
      test(`${input} reorder is saved`, async ({ page }) => {
        await expectOrder(page, [A, B, C]);
        const saved = page.waitForResponse((res) =>
          isServerAction(res.request()),
        );
        if (input === "mouse")
          await moveDownWithMouse(page, row(page, A), row(page, B));
        else await moveDownWithKeyboard(page, row(page, A));
        await saved;

        await expectOrder(page, [B, A, C]);
        await page.reload();
        await waitForHydration(page);
        await expectOrder(page, [B, A, C]);
      });
    }

    test("failed toggle, delete and reorder are undone and reported", async ({
      page,
    }) => {
      await page.route("**/*", (route) =>
        isServerAction(route.request()) ? route.abort() : route.fallback(),
      );
      const failure = page
        .getByRole("alert")
        .filter({ hasText: "Wijziging niet opgeslagen" });
      const checkbox = row(page, A).getByRole("checkbox");
      const attempt = async (change: () => Promise<void>) => {
        await page.reload();
        await waitForHydration(page);
        await expectOrder(page, [A, B, C]);
        await expect(failure).toHaveCount(0);
        await change();
        await expect(failure).toBeVisible();
        await expectOrder(page, [A, B, C]);
      };

      await attempt(() => checkbox.click());
      await expect(checkbox).not.toBeChecked();
      await attempt(() =>
        row(page, B)
          .getByRole("button", { name: /verwijderen/i })
          .click(),
      );
      await attempt(() => moveDownWithMouse(page, row(page, A), row(page, B)));
    });
  });
}
