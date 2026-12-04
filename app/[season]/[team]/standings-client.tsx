"use client";

import { useState, useTransition } from "react";
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Outcome } from "@/lib/promotions";
import { KIND_LABEL, KIND_STYLE } from "@/lib/standings";
import { removeStanding, reorderGroup, updateStat, uploadCrest } from "./standings-actions";

export type Entry = {
  id: string; clubId: string; name: string; crestUrl: string | null;
  played: number | null; points: number | null; outcome: Outcome;
};

const statInput = "w-14 rounded border border-slate-300 bg-white px-1.5 py-1 text-center text-sm";
const ROW = "flex items-center gap-2 border-b border-l-8 border-b-slate-200 px-2 py-1.5";

const initials = (name: string) =>
  name.replace(/[^\p{L}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function Badge({ entry, position }: { entry: Entry; position: number }) {
  return (
    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${KIND_STYLE[entry.outcome.kind].badge}`}>
      {position}
    </span>
  );
}

function CrestImage({ entry }: { entry: Entry }) {
  // eslint-disable-next-line @next/next/no-img-element
  return entry.crestUrl ? <img src={entry.crestUrl} alt="" className="h-full w-full object-contain" /> : <>{initials(entry.name)}</>;
}

function Name({ entry }: { entry: Entry }) {
  const { kind, note } = entry.outcome;
  const status = [KIND_LABEL[kind], note && `(${note})`].filter(Boolean).join(" ");
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-semibold">{entry.name}</span>
      {status && <span className="block text-xs text-slate-900">{status}</span>}
    </span>
  );
}

const crestBox = "flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-xs font-semibold text-slate-600 ring-1 ring-slate-300";

function StaticRow({ entry, position }: { entry: Entry; position: number }) {
  return (
    <li className={`${ROW} ${KIND_STYLE[entry.outcome.kind].row}`}>
      <Badge entry={entry} position={position} />
      <span className={crestBox}><CrestImage entry={entry} /></span>
      <Name entry={entry} />
      <span className="shrink-0 text-sm tabular-nums">{entry.played ?? "-"} PJ · {entry.points ?? "-"} pts</span>
    </li>
  );
}

function EditableRow({ entry, position, path }: { entry: Entry; position: number; path: string }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: entry.id });
  const [pending, startTransition] = useTransition();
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
      className={`${ROW} ${KIND_STYLE[entry.outcome.kind].row}`}
    >
      <button
        ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" aria-label={`Mover ${entry.name}`}
        className="cursor-grab touch-none px-1 text-slate-500 hover:text-slate-900"
      >
        <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">
          <circle cx="4" cy="3" r="1.6" /><circle cx="10" cy="3" r="1.6" /><circle cx="4" cy="9" r="1.6" />
          <circle cx="10" cy="9" r="1.6" /><circle cx="4" cy="15" r="1.6" /><circle cx="10" cy="15" r="1.6" />
        </svg>
      </button>
      <Badge entry={entry} position={position} />
      <label title="Cambiar escudo" className={`${crestBox} cursor-pointer`}>
        <CrestImage entry={entry} />
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => uploadFile(e.target.files?.[0])} />
      </label>
      <Name entry={entry} />
      <input type="number" min={0} placeholder="PJ" aria-label="Partidos jugados" defaultValue={entry.played ?? ""} className={statInput} onBlur={(e) => saveStat("played", entry.played, e.target.value)} />
      <input type="number" min={0} placeholder="Pts" aria-label="Puntos" defaultValue={entry.points ?? ""} className={statInput} onBlur={(e) => saveStat("points", entry.points, e.target.value)} />
      <button type="button" onClick={() => startTransition(() => removeStanding(entry.id, path))} className="text-sm text-red-800 hover:underline">Quitar</button>
    </li>
  );
}

export default function SortableGroup({ groupId, entries, path, canEdit }: {
  groupId: string; entries: Entry[]; path: string; canEdit: boolean;
}) {
  const [order, setOrder] = useState(entries.map((e) => e.id));
  const [pending, startTransition] = useTransition();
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
  if (!canEdit) return <ul>{entries.map((e, i) => <StaticRow key={e.id} entry={e} position={i + 1} />)}</ul>;
  return (
    <DndContext id={groupId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className={pending ? "opacity-60" : ""}>
          {ids.map((id, i) => <EditableRow key={id} entry={byId.get(id)!} position={i + 1} path={path} />)}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
