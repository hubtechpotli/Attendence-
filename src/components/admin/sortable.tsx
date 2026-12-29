"use client";
import { closestCenter, DndContext, type DragEndEvent, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useId, useState } from "react";
import { reorder } from "@/actions/setup";
import { useAct } from "@/lib/use-act";

export function SortableList<T extends { id: string; name: string }>({ kind, items, render }: { kind: "team" | "brand" | "activity"; items: T[]; render: (item: T) => ReactNode }) {
  const id = useId();
  const router = useRouter();
  const { act } = useAct();
  const [order, setOrder] = useState<string[] | null>(null);
  const list = order ? [...items].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : items;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const end = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = list.map((i) => i.id);
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setOrder(next);
    act(() => reorder({ kind, ids: next }), { quiet: true, onOk: () => router.refresh(), onFail: () => setOrder(null) });
  };
  return (
    <DndContext id={id} sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
      <SortableContext items={list.map((i) => i.id)} strategy={verticalListSortingStrategy}><ul>{list.map((i) => <Row key={i.id} id={i.id} name={i.name}>{render(i)}</Row>)}</ul></SortableContext>
    </DndContext>
  );
}

function Row({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={isDragging ? "relative z-10 rounded-[20px] bg-surface-2" : undefined}>
      <div className="flex min-h-14 items-center gap-1">
        <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={`Move ${name}`} className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted active:cursor-grabbing"><GripVertical className="size-5" /></button>
        <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      </div>
    </li>
  );
}
