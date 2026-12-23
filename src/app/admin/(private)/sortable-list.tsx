"use client";

import {
  startTransition,
  useOptimistic,
  useState,
  type ReactNode,
} from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";

type SortableItem = { id: string; published: boolean };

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

  /** Resolves to whether the change was saved. */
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

export function SortableList<T extends SortableItem>({
  id,
  testId,
  list,
  emptyText,
  children,
}: {
  id: string;
  testId?: string;
  list: Pick<
    ReturnType<typeof useSortableList<T>>,
    "items" | "failed" | "reorder"
  >;
  emptyText: string;
  children: (item: T) => ReactNode;
}) {
  const { items, failed, reorder } = list;
  const ids = items.map((item) => item.id);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;

    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    // A row can disappear mid-drag when fresh server data arrives.
    if (from === -1 || to === -1) return;

    startTransition(async () => {
      await reorder(arrayMove(ids, from, to));
    });
  }

  return (
    <div>
      {failed && (
        <p
          role="alert"
          className="sticky top-16 z-10 mb-2 md:top-4 rounded-md border border-destructive bg-white p-3 text-sm text-destructive"
        >
          Wijziging niet opgeslagen. De lijst is teruggezet; probeer het
          opnieuw.
        </p>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-stone-500">{emptyText}</p>
      ) : (
        <DndContext
          id={id}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul data-testid={testId} className="space-y-2">
              {items.map(children)}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

export function SortableRow({
  id,
  testId,
  className,
  children,
}: {
  id: string;
  testId: string;
  className?: string;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={testId}
      className={cn(
        "flex items-center gap-4 rounded-md border border-stone-200 p-3",
        className,
      )}
    >
      <button
        {...attributes}
        {...listeners}
        type="button"
        aria-label="Slepen om te herordenen"
        className="cursor-grab text-stone-400 hover:text-stone-600 shrink-0"
      >
        ⠿
      </button>
      {children}
    </li>
  );
}
