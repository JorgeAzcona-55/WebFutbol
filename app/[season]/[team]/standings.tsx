import Link from "next/link";
import { db, must } from "@/lib/db";
import { computeOutcomes, formatAverage, pointsPerGame, type DivisionInfo, type Outcome } from "@/lib/promotions";
import { KIND_LABEL, KIND_STYLE, zoneRange, type OutcomeKind, type Zone } from "@/lib/standings";
import { button, card, input, td, th } from "@/lib/ui";
import { addClubs, addGroup, importStandings, seedDivisions } from "./standings-actions";
import SortableGroup, { type Entry } from "./standings-client";

type Division = { id: string; name: string; level: number; zones: Zone[]; wildcards: number };
type Group = { id: string; division_id: string; name: string };
type Row = {
  id: string; group_id: string; played: number | null; points: number | null;
  clubs: { id: string; name: string; crest_url: string | null };
};

const SUMMARY_KINDS: OutcomeKind[] = ["promotion", "playoff", "blocked", "relegation", "forced_relegation"];
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "es", { numeric: true });

function Chip({ kind, children }: { kind: OutcomeKind; children: React.ReactNode }) {
  return <span className={`rounded border-l-8 px-2 py-1 text-xs font-medium ${KIND_STYLE[kind].row}`}>{children}</span>;
}

function Summary({ items }: { items: { kind: OutcomeKind; label: string }[] }) {
  const lists = SUMMARY_KINDS.map((kind) => ({ kind, names: items.filter((i) => i.kind === kind).map((i) => i.label) }))
    .filter((l) => l.names.length > 0);
  if (lists.length === 0) return <p className="text-sm text-slate-500">Sin equipos todavía.</p>;
  return (
    <div className="space-y-2 text-sm">
      {lists.map((l) => (
        <p key={l.kind}><Chip kind={l.kind}>{KIND_LABEL[l.kind]}</Chip> <span className="ml-1">{l.names.join(", ")}</span></p>
      ))}
    </div>
  );
}

function ImportForm({ teamId, path }: { teamId: string; path: string }) {
  return (
    <details className={card}>
      <summary className="cursor-pointer text-sm font-medium text-blue-800">Importar clasificaciones (pegar texto)</summary>
      <form action={importStandings} className="mt-3 space-y-2">
        <input type="hidden" name="team_id" value={teamId} /><input type="hidden" name="path" value={path} />
        <p className="text-xs text-slate-600">
          Un bloque por grupo, separados por una línea en blanco: primero el título (por ejemplo &quot;Infantil Autonomica Grupo 1&quot;) y debajo los equipos de 1º a último. Reemplaza los grupos que incluyas.
        </p>
        <textarea name="text" required rows={12} className={`${input} w-full font-mono`} />
        <button className={button}>Importar</button>
      </form>
    </details>
  );
}

export default async function StandingsTab({ teamId, path, divId, admin }: { teamId: string; path: string; divId?: string; admin: boolean }) {
  const divisions = must<Division[]>(
    await db.from("divisions").select("id,name,level,zones,wildcards").eq("team_id", teamId).order("sort"),
  );
  const hidden = <input type="hidden" name="path" value={path} />;

  if (divisions.length === 0) {
    return (
      <div className="space-y-4">
        <section className={card}>
          <h2 className="mb-2 text-lg font-semibold">Clasificaciones de otras categorías</h2>
          {admin ? (
            <>
              <p className="mb-4 text-sm text-slate-600">
                Crea las categorías (División de Honor, Autonómica, Preferente, Primera y Segunda, con los 4 grupos de la segunda fase) o importa directamente las clasificaciones.
              </p>
              <form action={seedDivisions}>
                <input type="hidden" name="team_id" value={teamId} />{hidden}
                <button className={button}>Crear categorías</button>
              </form>
            </>
          ) : <p className="text-sm text-slate-600">Todavía no hay clasificaciones.</p>}
        </section>
        {admin && <ImportForm teamId={teamId} path={path} />}
      </div>
    );
  }

  const groups = must<Group[]>(
    await db.from("division_groups").select("id,division_id,name").in("division_id", divisions.map((d) => d.id)),
  ).sort(byName);
  const rows = must<Row[]>(
    await db.from("standings").select("id,group_id,played,points,clubs(id,name,crest_url)")
      .in("group_id", groups.map((g) => g.id)).order("rank").overrideTypes<Row[], { merge: false }>(),
  );
  const clubNames = admin ? must<{ name: string }[]>(await db.from("clubs").select("name").order("name")) : [];

  const groupsOf = (d: Division) => groups.filter((g) => g.division_id === d.id);
  const rowsOf = (g: Group) => rows.filter((r) => r.group_id === g.id);
  // rules cross categories, so the outcome of every team is computed from all the divisions together
  const outcomes = computeOutcomes(divisions.map((d): DivisionInfo => ({
    name: d.name, level: d.level, zones: d.zones, wildcards: d.wildcards,
    groups: groupsOf(d).map((g) => ({
      entries: rowsOf(g).map((r, i) => ({ id: r.id, clubId: r.clubs.id, position: i + 1, played: r.played, points: r.points })),
    })),
  })));
  const outcomeOf = (id: string): Outcome => outcomes.get(id) ?? { kind: "none" };
  const summaryOf = (d: Division) => {
    const several = groupsOf(d).length > 1;
    return groupsOf(d).flatMap((g) => rowsOf(g).map((r) => ({
      kind: outcomeOf(r.id).kind, label: several ? `${r.clubs.name} (${g.name})` : r.clubs.name,
    })));
  };

  const showSummary = divId === "resumen";
  const current = divisions.find((d) => d.id === divId) ?? divisions[0];
  const pill = (active: boolean) =>
    `rounded-full px-3 py-1 text-sm font-medium ${active ? "bg-blue-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100"}`;
  const nav = (
    <nav className="flex flex-wrap gap-2">
      <Link href={`${path}?tab=clasificaciones&div=resumen`} className={pill(showSummary)}>Resumen</Link>
      {divisions.map((d) => (
        <Link key={d.id} href={`${path}?tab=clasificaciones&div=${d.id}`} className={pill(!showSummary && d.id === current.id)}>{d.name}</Link>
      ))}
    </nav>
  );

  if (showSummary) {
    return (
      <div className="space-y-4">
        {nav}
        <div className="grid gap-4 lg:grid-cols-2">
          {divisions.map((d) => (
            <section key={d.id} className={card}>
              <h2 className="mb-2 text-lg font-semibold">{d.name}</h2>
              <Summary items={summaryOf(d)} />
            </section>
          ))}
        </div>
        {admin && <ImportForm teamId={teamId} path={path} />}
      </div>
    );
  }

  // best teams of the position after the next-phase places (Segunda): ranked by points per game played
  const wildcardPosition = current.wildcards > 0
    ? Math.max(0, ...current.zones.filter((z) => z.kind === "next_phase").map((z) => z.to)) + 1 : null;
  const candidates = wildcardPosition === null ? [] : groupsOf(current).flatMap((g) => {
    const r = rowsOf(g)[wildcardPosition - 1];
    return r ? [{ group: g.name, row: r, avg: pointsPerGame(r) }] : [];
  }).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));

  return (
    <div className="space-y-4">
      {nav}
      {admin && <datalist id="clubs-list">{clubNames.map((c) => <option key={c.name} value={c.name} />)}</datalist>}
      <section className={card}>
        <h2 className="mb-2 text-lg font-semibold">{current.name}</h2>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {current.zones.map((z) => <Chip key={`${z.from}-${z.kind}`} kind={z.kind}>{zoneRange(z)}: {KIND_LABEL[z.kind]}</Chip>)}
          <Chip kind="blocked">{KIND_LABEL.blocked}</Chip>
          <Chip kind="forced_relegation">{KIND_LABEL.forced_relegation}</Chip>
          {wildcardPosition !== null && (
            <span className="rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
              Los {current.wildcards} mejores {wildcardPosition}º también pasan (más puntos por partido)
            </span>
          )}
        </div>
        <Summary items={summaryOf(current)} />
      </section>

      {wildcardPosition !== null && (
        <section className={card}>
          <h3 className="mb-1 font-semibold">Los {wildcardPosition}º de cada grupo</h3>
          <p className="mb-3 text-xs text-slate-600">Pasan los {current.wildcards} con más puntos de media: puntos entre partidos jugados. Se calcula con los PJ y puntos de cada equipo.</p>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full">
              <thead><tr>{["Grupo", "Equipo", "PJ", "Pts", "Media", ""].map((t) => <th key={t} className={th}>{t}</th>)}</tr></thead>
              <tbody>
                {candidates.map(({ group, row, avg }) => {
                  const passes = outcomeOf(row.id).kind === "next_phase";
                  return (
                    <tr key={row.id} className={passes ? "bg-sky-300 font-semibold" : ""}>
                      <td className={td}>{group}</td><td className={td}>{row.clubs.name}</td>
                      <td className={td}>{row.played ?? "-"}</td><td className={td}>{row.points ?? "-"}</td>
                      <td className={td}>{avg === null ? "-" : formatAverage(avg)}</td>
                      <td className={td}>{passes ? "Pasa a segunda fase" : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {groupsOf(current).map((g) => {
          const entries: Entry[] = rowsOf(g).map((r) => ({
            id: r.id, clubId: r.clubs.id, name: r.clubs.name, crestUrl: r.clubs.crest_url,
            played: r.played, points: r.points, outcome: outcomeOf(r.id),
          }));
          return (
            <section key={g.id} className={`${card} overflow-hidden p-0`}>
              <h3 className="flex justify-between bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">
                <span>{g.name}</span><span className="font-normal text-slate-500">{entries.length} equipos</span>
              </h3>
              <SortableGroup groupId={g.id} entries={entries} path={path} canEdit={admin} />
              {admin && (
                <form action={addClubs} className="flex gap-2 border-t border-slate-100 px-4 py-3">
                  <input type="hidden" name="group_id" value={g.id} />{hidden}
                  <input name="names" list="clubs-list" required autoComplete="off" placeholder="Escribe el nombre del equipo" className={`${input} min-w-0 flex-1`} />
                  <button className={button}>Añadir</button>
                </form>
              )}
            </section>
          );
        })}
      </div>

      {admin && (
        <>
          <form action={addGroup}>
            <input type="hidden" name="division_id" value={current.id} />{hidden}
            <button className={button}>Añadir grupo</button>
          </form>
          <ImportForm teamId={teamId} path={path} />
        </>
      )}
    </div>
  );
}
