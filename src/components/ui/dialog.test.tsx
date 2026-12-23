import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

let container: HTMLDivElement;
let root: Root;

function renderDialog(open: boolean) {
  act(() =>
    root.render(
      <Dialog open={open} onOpenChange={renderDialog}>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Description</DialogDescription>
        </DialogContent>
      </Dialog>,
    ),
  );
}

const dialog = () => document.querySelector("[role='dialog']");

function pressOverlay() {
  const overlay = dialog()?.previousElementSibling;
  if (!overlay) throw new Error("No overlay rendered");
  act(() => {
    for (const type of ["pointerdown", "pointerup", "click"]) {
      overlay.dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true }),
      );
    }
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Holds back the timer in which Radix attaches its outside-click listener.
  vi.useFakeTimers();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  renderDialog(true);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("closes on an overlay click that lands as soon as the dialog appears", () => {
  pressOverlay();

  expect(dialog()).toBeNull();
});
