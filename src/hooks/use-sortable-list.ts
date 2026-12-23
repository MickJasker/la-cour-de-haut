"use client";

import { useOptimistic, useState } from "react";

export type SortableItem = { id: string; published: boolean };

type Change =
  | { kind: "publish"; id: string; published: boolean }
  | { kind: "delete"; id: string }
  | { kind: "reorder"; ids: string[] };

// React replays pending changes on top of fresh server data, so applying a
// change that the data already contains must be a no-op.
function applyChange<T extends SortableItem>(items: T[], change: Change): T[] {
  switch (change.kind) {
    case "publish":
      return items.map((item) =>
        item.id === change.id ? { ...item, published: change.published } : item,
      );
    case "delete":
      return items.filter((item) => item.id !== change.id);
    case "reorder": {
      const rank = (item: T) => {
        const index = change.ids.indexOf(item.id);
        return index === -1 ? change.ids.length : index;
      };
      return items.toSorted((a, b) => rank(a) - rank(b));
    }
  }
}

/**
 * Optimistic publish, delete and reorder on top of `serverItems`. Call the
 * returned functions inside a transition: React drops the optimistic change
 * when that transition ends, which leaves the last saved state after a failure.
 */
export function useSortableList<T extends SortableItem>(
  serverItems: T[],
  actions: {
    setPublished: (id: string, published: boolean) => Promise<void>;
    remove: (id: string) => Promise<void>;
    reorder: (ids: string[]) => Promise<void>;
  },
) {
  const [items, applyOptimistically] = useOptimistic(
    serverItems,
    applyChange<T>,
  );
  const [failed, setFailed] = useState(false);

  async function save(change: Change, action: () => Promise<void>) {
    setFailed(false);
    applyOptimistically(change);
    try {
      await action();
      return true;
    } catch (error) {
      console.error(`Failed to save ${change.kind} change`, error);
      setFailed(true);
      return false;
    }
  }

  return {
    items,
    failed,
    setPublished: (id: string, published: boolean) =>
      save({ kind: "publish", id, published }, () =>
        actions.setPublished(id, published),
      ),
    remove: (id: string) =>
      save({ kind: "delete", id }, () => actions.remove(id)),
    reorder: (ids: string[]) =>
      save({ kind: "reorder", ids }, () => actions.reorder(ids)),
  };
}
