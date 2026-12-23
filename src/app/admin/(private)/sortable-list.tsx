"use client";

import { startTransition, type ReactNode } from "react";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { useSortableList, SortableItem } from "@/hooks/use-sortable-list";
import { cn } from "@/lib/utils";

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
        <Alert
          variant="destructive"
          className="sticky top-16 z-10 mb-2 md:top-4"
        >
          <AlertDescription>
            Wijziging niet opgeslagen. De lijst is teruggezet; probeer het
            opnieuw.
          </AlertDescription>
        </Alert>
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
