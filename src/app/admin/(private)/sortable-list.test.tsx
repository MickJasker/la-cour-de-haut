import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { galleryImage, poi, review } from "@/db/schema";
import { GalleryList } from "./gallery/gallery-client";
import * as galleryActions from "./gallery/actions";
import { PoiClient } from "./pois/poi-client";
import * as poiActions from "./pois/actions";
import { ReviewsList } from "./reviews/reviews-client";
import * as reviewActions from "./reviews/actions";

vi.mock("./pois/actions", () => ({
  createPoiAction: vi.fn(),
  updatePoiAction: vi.fn(),
  togglePoiPublishedAction: vi.fn(),
  deletePoiAction: vi.fn(),
  reorderPoisAction: vi.fn(),
}));
vi.mock("./gallery/actions", () => ({
  uploadGalleryImageAction: vi.fn(),
  togglePublishedAction: vi.fn(),
  deleteGalleryImageAction: vi.fn(),
  reorderGalleryImagesAction: vi.fn(),
  saveAltTextAction: vi.fn(),
}));
vi.mock("./reviews/actions", () => ({
  toggleReviewPublishedAction: vi.fn(),
  deleteReviewAction: vi.fn(),
  reorderReviewsAction: vi.fn(),
}));
vi.mock("./upload-file", () => ({ uploadAdminImage: vi.fn() }));
vi.mock("@/components/rich-text-editor", () => ({
  RichTextEditor: () => null,
}));

const createdAt = new Date("2026-01-01T00:00:00Z");

function makePoi(id: string, sortOrder: number): typeof poi.$inferSelect {
  return {
    id,
    slug: id,
    title: { nl: `POI ${id}` },
    body: { nl: "Beschrijving" },
    detail: null,
    imageUrl: "/poi.jpg",
    distanceKm: null,
    sortOrder,
    published: false,
    createdAt,
  };
}

function makeImage(
  id: string,
  sortOrder: number,
): typeof galleryImage.$inferSelect {
  return {
    id,
    imageUrl: "/gallery.jpg",
    altText: null,
    sortOrder,
    published: false,
    width: null,
    height: null,
    createdAt,
  };
}

function makeReview(id: string, sortOrder: number): typeof review.$inferSelect {
  return {
    id,
    authorName: `Gast ${id}`,
    rating: 5,
    reviewDate: "2026-06-01",
    source: "airbnb",
    originalLocale: "nl",
    originalBody: "Mooi",
    body: { nl: "Mooi" },
    bodySource: { nl: "human" },
    published: false,
    sortOrder,
    createdAt,
  };
}

function lists<T extends { published: boolean }>(
  make: (id: string, sortOrder: number) => T,
  render: (items: T[]) => ReactNode,
) {
  return (ids: string[], publishedIds: string[] = []) =>
    render(
      ids.map((id, index) => ({
        ...make(id, index * 10),
        published: publishedIds.includes(id),
      })),
    );
}

const LISTS = [
  {
    name: "POI list",
    render: lists(makePoi, (items) => <PoiClient pois={items} />),
    toggle: vi.mocked(poiActions.togglePoiPublishedAction),
    remove: vi.mocked(poiActions.deletePoiAction),
    reorder: vi.mocked(poiActions.reorderPoisAction),
  },
  {
    name: "gallery list",
    render: lists(makeImage, (items) => <GalleryList images={items} />),
    toggle: vi.mocked(galleryActions.togglePublishedAction),
    remove: vi.mocked(galleryActions.deleteGalleryImageAction),
    reorder: vi.mocked(galleryActions.reorderGalleryImagesAction),
  },
  {
    name: "review list",
    render: lists(makeReview, (items) => <ReviewsList reviews={items} />),
    toggle: vi.mocked(reviewActions.toggleReviewPublishedAction),
    remove: vi.mocked(reviewActions.deleteReviewAction),
    reorder: vi.mocked(reviewActions.reorderReviewsAction),
  },
];

const ROW_HEIGHT = 50;
const FAILURE = /niet opgeslagen/i;

let container: HTMLElement;
let root: Root;

const rows = () => [
  ...container.querySelectorAll<HTMLElement>("li[data-testid*='-row-']"),
];
const order = () => rows().map((row) => row.dataset.testid!.split("-row-")[1]);

function row(id: string) {
  const found = rows().find((el) => el.dataset.testid!.endsWith(`-row-${id}`));
  if (!found) throw new Error(`No row for ${id}`);
  return found;
}
const checkbox = (id: string) =>
  row(id).querySelector<HTMLElement>("[role='checkbox']")!;
const isPublished = (id: string) =>
  checkbox(id).getAttribute("aria-checked") === "true";
const deleteButton = (id: string) =>
  [...row(id).querySelectorAll("button")].find(
    (button) => button.textContent === "Verwijderen",
  )!;
const handle = (id: string) =>
  row(id).querySelector<HTMLElement>("[aria-label='Slepen om te herordenen']")!;
const alertText = () =>
  container.querySelector("[role='alert']")?.textContent ?? "";

const show = (node: ReactNode) => act(async () => root.render(node));
const click = (element: HTMLElement) => act(async () => element.click());

// dnd-kit attaches its document listeners and measures rows in timers.
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

async function moveDownWithKeyboard(id: string) {
  for (const code of ["Space", "ArrowDown", "Space"]) {
    await act(async () => {
      const target = code === "Space" ? handle(id) : document;
      target.dispatchEvent(
        new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true }),
      );
    });
    await settle();
  }
}

async function moveDownWithMouse(id: string) {
  const startY = order().indexOf(id) * ROW_HEIGHT + 10;
  const pointer = (type: string, target: EventTarget, clientY: number) =>
    act(async () => {
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          isPrimary: true,
          button: 0,
          clientX: 10,
          clientY,
        }),
      );
    });
  await pointer("pointerdown", handle(id), startY);
  await pointer("pointermove", document, startY + 5);
  await settle();
  await pointer("pointermove", document, startY + ROW_HEIGHT);
  await settle();
  await pointer("pointerup", document, startY + ROW_HEIGHT);
  await settle();
}

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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
  vi.spyOn(console, "error").mockImplementation(() => {});
  Element.prototype.scrollIntoView = () => {};
  // jsdom has no layout; stack the rows so dnd-kit can tell them apart.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const index = rows().findIndex((el) => el.contains(this));
      return new DOMRect(0, Math.max(index, 0) * ROW_HEIGHT, 300, ROW_HEIGHT);
    },
  );
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe.each(LISTS)("$name", ({ render, toggle, remove, reorder }) => {
  it("undoes a failed publish toggle and reports it", async () => {
    const save = deferred();
    toggle.mockReturnValue(save.promise);
    await show(render(["a", "b"]));

    await click(checkbox("a"));
    expect(isPublished("a")).toBe(true);
    expect(alertText()).toBe("");

    await act(async () => save.reject(new Error("offline")));
    expect(isPublished("a")).toBe(false);
    expect(alertText()).toMatch(FAILURE);
  });

  it("puts a row back when its delete fails and reports it", async () => {
    const save = deferred();
    remove.mockReturnValue(save.promise);
    await show(render(["a", "b", "c"]));

    await click(deleteButton("b"));
    expect(order()).toEqual(["a", "c"]);

    await act(async () => save.reject(new Error("offline")));
    expect(order()).toEqual(["a", "b", "c"]);
    expect(alertText()).toMatch(FAILURE);
  });

  it("puts the only row back when its delete fails", async () => {
    remove.mockRejectedValue(new Error("offline"));
    await show(render(["a"]));

    await click(deleteButton("a"));
    expect(order()).toEqual(["a"]);
    expect(alertText()).toMatch(FAILURE);
  });

  it.each([
    ["mouse", moveDownWithMouse],
    ["keyboard", moveDownWithKeyboard],
  ])("saves the new order after a %s reorder", async (_input, moveDown) => {
    const save = deferred();
    reorder.mockReturnValue(save.promise);
    await show(render(["a", "b", "c"]));

    await moveDown("a");
    expect(order()).toEqual(["b", "a", "c"]);
    expect(reorder).toHaveBeenCalledExactlyOnceWith(["b", "a", "c"]);

    await act(async () => {
      root.render(render(["b", "a", "c"]));
      save.resolve();
    });
    expect(order()).toEqual(["b", "a", "c"]);
    expect(alertText()).toBe("");
  });

  it("restores the order when a reorder fails and reports it", async () => {
    const save = deferred();
    reorder.mockReturnValue(save.promise);
    await show(render(["a", "b", "c"]));

    await moveDownWithMouse("a");
    expect(order()).toEqual(["b", "a", "c"]);

    await act(async () => save.reject(new Error("offline")));
    expect(order()).toEqual(["a", "b", "c"]);
    expect(alertText()).toMatch(FAILURE);
  });

  it("drops the failure message once a later change is saved", async () => {
    toggle.mockRejectedValueOnce(new Error("offline"));
    toggle.mockResolvedValueOnce(undefined);
    await show(render(["a"]));

    await click(checkbox("a"));
    expect(alertText()).toMatch(FAILURE);

    await click(checkbox("a"));
    expect(alertText()).toBe("");
  });

  it("shows new server data", async () => {
    await show(render(["a", "b"]));
    await show(render(["c", "a"], ["a"]));

    expect(order()).toEqual(["c", "a"]);
    expect(isPublished("a")).toBe(true);
    expect(isPublished("c")).toBe(false);
  });
});
