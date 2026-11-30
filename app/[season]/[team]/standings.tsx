import Link from "next/link";
import { db, must } from "@/lib/db";
import { KIND_LABEL, KIND_STYLE, zoneRange, type Zone } from "@/lib/standings";
import { button, card, input } from "@/lib/ui";
import { addClubs, addGroup, seedDivisions } from "./standings-actions";
import SortableGroup, { type Entry } from "./standings-client";

type Division = { id: string; name: string; zones: Zone[]; wildcards: number };
type Group = { id: string; name: string };
type Row = {
  id: string; group_id: string; played: number | null; points: number | null; wildcard: boolean;
  clubs: { id: string; name: string; crest_url: string | null };
};

export default async function StandingsTab({ teamId, path, divId }: { teamId: string; path: string; divId?: string }) {
  const divisions = must<Division[]>(
    await db.from("divisions").select("id,name,zones,wildcards").eq("team_id", teamId).order("sort"),
  );
  const hidden = <><input type="hidden" name="path" value={path} /></>;

  if (divisions.length === 0) {
    return (
      <section className={card}>
        <h2 className="mb-2 text-lg font-semibold">Clasificaciones de otras categorías</h2>
        <p className="mb-4 text-sm text-slate-600">
          Crea las categorías (División de Honor, Autonómica, Preferente, Primera y Segunda, con los 4 grupos de la segunda fase) para empezar a rellenar las clasificaciones.
        </p>
        <form action={seedDivisions}>
          <input type="hidden" name="team_id" value={teamId} />{hidden}
          <button className={button}>Crear categorías</button>
        </form>
      </section>
    );
  }

  const current = divisions.find((d) => d.id === divId) ?? divisions[0];
  const groups = must<Group[]>(await db.from("division_groups").select("id,name").eq("division_id", current.id))
    .sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
  const rows = must<Row[]>(
    await db.from("standings").select("id,group_id,played,points,wildcard,clubs(id,name,crest_url)")
      .in("group_id", groups.map((g) => g.id)).order("rank").overrideTypes<Row[], { merge: false }>(),
  );
  const nextPhaseEnd = Math.max(0, ...current.zones.filter((z) => z.kind === "next_phase").map((z) => z.to));
  const wildcardPos = current.wildcards > 0 ? nextPhaseEnd + 1 : null;
  const marked = rows.filter((r) => r.wildcard).length;

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-2">
        {divisions.map((d) => (
          <Link
            key={d.id} href={`${path}?tab=clasificaciones&div=${d.id}`}
            className={`rounded-full px-3 py-1 text-sm font-medium ${d.id === current.id ? "bg-blue-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"}`}
          >
            {d.name}
          </Link>
        ))}
      </nav>

      <section className={card}>
        <h2 className="mb-2 text-lg font-semibold">{current.name}</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {current.zones.map((z) => (
            <span key={`${z.from}-${z.kind}`} className={`rounded px-2 py-1 ${KIND_STYLE[z.kind]}`}>{zoneRange(z)}: {KIND_LABEL[z.kind]}</span>
          ))}
          {current.wildcards > 0 && (
            <span className={`rounded px-2 py-1 ${marked > current.wildcards ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"}`}>
              Mejores cuartos marcados: {marked} de {current.wildcards}
            </span>
          )}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {groups.map((g) => {
          const entries: Entry[] = rows.filter((r) => r.group_id === g.id).map((r) => ({
            id: r.id, clubId: r.clubs.id, name: r.clubs.name, crestUrl: r.clubs.crest_url,
            played: r.played, points: r.points, wildcard: r.wildcard,
          }));
          return (
            <section key={g.id} className={`${card} overflow-hidden p-0`}>
              <h3 className="flex justify-between bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">
                <span>{g.name}</span><span className="font-normal text-slate-500">{entries.length} equipos</span>
              </h3>
              <SortableGroup groupId={g.id} entries={entries} zones={current.zones} wildcardPos={wildcardPos} path={path} />
              <details className="border-t border-slate-100 px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium text-blue-800">Añadir equipos</summary>
                <form action={addClubs} className="mt-3 space-y-2">
                  <input type="hidden" name="group_id" value={g.id} />{hidden}
                  <textarea name="names" required rows={5} placeholder={"Un equipo por línea,\nde 1º a último"} className={`${input} w-full`} />
                  <button className={button}>Añadir</button>
                </form>
              </details>
            </section>
          );
        })}
      </div>

      <form action={addGroup}>
        <input type="hidden" name="division_id" value={current.id} />{hidden}
        <button className={button}>Añadir grupo</button>
      </form>
    </div>
  );
}
