import { expect, type Page, type Request } from "@playwright/test";

export const isServerAction = (request: Request) =>
  request.method() === "POST" && "next-action" in request.headers();

/**
 * Runs `trigger` and waits until the server action it starts has fully
 * responded. `waitForLoadState("networkidle")` can't do this: it is about the
 * page load, so on a loaded page it returns at once, with the save in flight.
 */
export async function waitForServerAction(
  page: Page,
  trigger: () => Promise<void>,
) {
  const [response] = await Promise.all([
    page.waitForResponse((res) => isServerAction(res.request())),
    trigger(),
  ]);
  expect(response.ok()).toBe(true);
  expect(await response.finished()).toBeNull();
}
