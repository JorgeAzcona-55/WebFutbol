"use client";

import { useState, useTransition } from "react";
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { KIND_LABEL, KIND_STYLE, zoneAt, type Zone } from "@/lib/standings";
import { removeStanding, reorderGroup, toggleWildcard, updateStat, uploadCrest } from "./standings-actions";

export type Entry = {
  id: string; clubId: string; name: string; crestUrl: string | null;
  played: number | null; points: number | null; wildcard: boolean;
};

type RowProps = { entry: Entry; position: number; zones: Zone[]; wildcardPos: number | null; path: string };

const statInput = "w-14 rounded border border-slate-300 bg-white px-1.5 py-1 text-center text-sm";

const initials = (name: string) =>
  name.replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function Row({ entry, position, zones, wildcardPos, path }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: entry.id });
  const [pending, startTransition] = useTransition();
  const kind = entry.wildcard ? "next_phase" : zoneAt(zones, position);
  const saveStat = (field: "played" | "points", current: number | null, value: string) => {
    if (String(current ?? "") === value) return;
    startTransition(() => updateStat(entry.id, field, value === "" ? null : Number(value), path));
  };
  const uploadFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 900_000) { alert("El escudo debe pesar menos de 900 KB"); return; }
    const fd = new FormData();
    fd.set("club_id", entry.clubId);
    fd.set("path", path);
    fd.set("file", file);
    startTransition(() => uploadCrest(fd));
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : pending ? 0.7 : 1 }}
      className={`flex items-center gap-2 border-b border-slate-100 px-2 py-1.5 ${kind ? KIND_STYLE[kind] : "border-l-4 border-transparent bg-white"}`}
    >
      <button
        ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" aria-label={`Mover ${entry.name}`}
        className="cursor-grab touch-none px-1 text-slate-400 hover:text-slate-700"
      >
        <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">
          <circle cx="4" cy="3" r="1.6" /><circle cx="10" cy="3" r="1.6" /><circle cx="4" cy="9" r="1.6" />
          <circle cx="10" cy="9" r="1.6" /><circle cx="4" cy="15" r="1.6" /><circle cx="10" cy="15" r="1.6" />
        </svg>
      </button>
      <span className="w-6 text-right text-sm font-semibold text-slate-600">{position}</span>
      <label
        title="Cambiar escudo"
        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full bg-slate-200 text-xs font-semibold text-slate-600"
      >
        {entry.crestUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={entry.crestUrl} alt="" className="h-full w-full object-contain" />
        ) : initials(entry.name)}
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => uploadFile(e.target.files?.[0])} />
      </label>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{entry.name}</span>
      {kind && <span className="hidden text-xs text-slate-500 lg:inline">{entry.wildcard ? "Mejor 4º" : KIND_LABEL[kind]}</span>}
      {(wildcardPos === position || entry.wildcard) && (
        <button
          type="button" aria-pressed={entry.wildcard} onClick={() => startTransition(() => toggleWildcard(entry.id, path))}
          className={`rounded px-2 py-1 text-xs font-medium ${entry.wildcard ? "bg-blue-700 text-white" : "bg-white text-blue-800 ring-1 ring-blue-300"}`}
        >
          Mejor 4º
        </button>
      )}
      <input type="number" min={0} placeholder="PJ" aria-label="Partidos jugados" defaultValue={entry.played ?? ""} className={statInput} onBlur={(e) => saveStat("played", entry.played, e.target.value)} />
      <input type="number" min={0} placeholder="Pts" aria-label="Puntos" defaultValue={entry.points ?? ""} className={statInput} onBlur={(e) => saveStat("points", entry.points, e.target.value)} />
      <button type="button" onClick={() => startTransition(() => removeStanding(entry.id, path))} className="text-sm text-red-700 hover:underline">Quitar</button>
    </li>
  );
}

export default function SortableGroup({ groupId, entries, zones, wildcardPos, path }: {
  groupId: string; entries: Entry[]; zones: Zone[]; wildcardPos: number | null; path: string;
}) {
  const [order, setOrder] = useState(entries.map((e) => e.id));
  const [, startTransition] = useTransition();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const byId = new Map(entries.map((e): [string, Entry] => [e.id, e]));
  const ids = [...order.filter((id) => byId.has(id)), ...entries.map((e) => e.id).filter((id) => !order.includes(id))];

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setOrder(next);
    startTransition(() => reorderGroup(groupId, next, path));
  }

  if (ids.length === 0) return <p className="px-4 py-3 text-sm text-slate-500">Sin equipos todavía.</p>;
  return (
    <DndContext id={groupId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul>
          {ids.map((id, i) => (
            <Row key={id} entry={byId.get(id)!} position={i + 1} zones={zones} wildcardPos={wildcardPos} path={path} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
