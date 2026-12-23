import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { review } from "@/db/schema";

const push = vi.fn();
const router = { push };
const createReviewAction = vi.fn();
const updateReviewAction = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("./actions", () => ({ createReviewAction, updateReviewAction }));

const { ReviewForm } = await import("./review-form");

const existing: typeof review.$inferSelect = {
  id: "r1",
  authorName: "Marie",
  rating: 5,
  reviewDate: "2024-06-01",
  source: "airbnb",
  originalLocale: "en",
  originalBody: "Lovely",
  body: { en: "Lovely" },
  bodySource: { en: "human" },
  published: false,
  sortOrder: 0,
  createdAt: new Date("2024-06-01"),
};

const savedState = { success: true, errorMap: {}, errors: [] };

let container: HTMLDivElement;
let root: Root;

async function save() {
  await act(async () => {
    container
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("ReviewForm translation warnings", () => {
  it("returns to the list when everything was translated", async () => {
    updateReviewAction.mockResolvedValue(savedState);
    await act(async () => root.render(<ReviewForm existing={existing} />));

    await save();

    expect(push).toHaveBeenCalledWith("/admin/reviews");
  });

  it("stays open and names the failed locales, then leaves once a retry succeeds", async () => {
    updateReviewAction
      .mockResolvedValueOnce({ ...savedState, failures: ["fr", "de"] })
      .mockResolvedValueOnce(savedState);
    await act(async () => root.render(<ReviewForm existing={existing} />));

    await save();
    expect(container.textContent).toContain("Vertaling naar fr, de is mislukt");
    expect(push).not.toHaveBeenCalled();

    await save();
    expect(push).toHaveBeenCalledWith("/admin/reviews");
  });

  it("warns when the language was not detected", async () => {
    updateReviewAction.mockResolvedValue({
      ...savedState,
      languageUndetected: true,
    });
    await act(async () => root.render(<ReviewForm existing={existing} />));

    await save();

    expect(container.textContent).toContain(
      "De taal van de recensie is niet herkend",
    );
    expect(push).not.toHaveBeenCalled();
  });

  it("updates the created review when a new one is saved again after a warning", async () => {
    createReviewAction.mockResolvedValue({
      ...savedState,
      savedId: "new-id",
      failures: ["fr"],
    });
    updateReviewAction.mockResolvedValue(savedState);
    await act(async () => root.render(<ReviewForm />));
    await fill("#authorName", "Marie");
    await fill("#body", "Lovely");
    await pickDate();

    await save();
    await save();

    expect(createReviewAction).toHaveBeenCalledTimes(1);
    expect(updateReviewAction).toHaveBeenCalledExactlyOnceWith(
      "new-id",
      expect.anything(),
      expect.any(FormData),
    );
  });
});

async function fill(selector: string, value: string) {
  const element = container.querySelector(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(element),
      "value",
    )!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function pickDate() {
  await act(async () => {
    [...container.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("Pick a date"))!
      .click();
  });
  await act(async () => {
    document.querySelector<HTMLElement>("[role=gridcell] button")!.click();
  });
}
