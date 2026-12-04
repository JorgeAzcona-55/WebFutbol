import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { db, must } from "@/lib/db";
import { button, card, input, linkDanger, td, th } from "@/lib/ui";
import * as act from "./actions";
import StandingsTab from "./standings";

export const dynamic = "force-dynamic";

type Player = { id: string; name: string; shirt_number: number };
type Match = { id: string; phase: "league" | "second_phase"; round: number; rest: boolean; is_home: boolean | null; played_on: string | null; goals_for: number | null; goals_against: number | null; rivals: { name: string } | null };
type Goal = { match_id: string; player_id: string; goals: number };
type Absence = { match_id: string; player_id: string; reason: string | null };
type Totals = { player_id: string; name: string; shirt_number: number; league_goals: number; second_phase_goals: number; total_goals: number; unavailable_count: number };

const TABS = [["equipo", "Equipo"], ["goles", "Goles"], ["liga", "Liga"], ["desconvocados", "Desconvocados"], ["clasificaciones", "Clasificaciones"]] as const;
const PHASES = [["league", "Liga"], ["second_phase", "Segunda fase"]] as const;
const BADGE = { G: "bg-emerald-100 text-emerald-800", E: "bg-slate-200 text-slate-700", P: "bg-red-100 text-red-800" } as const;

const fmtDate = (d: string | null) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "";

function outcome(m: Match): keyof typeof BADGE | null {
  if (m.goals_for === null || m.goals_against === null) return null;
  return m.goals_for > m.goals_against ? "G" : m.goals_for < m.goals_against ? "P" : "E";
}

function summary(matches: Match[]) {
  const s = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 };
  for (const m of matches) {
    const r = outcome(m);
    if (!r) continue;
    s.played++; s.gf += m.goals_for!; s.ga += m.goals_against!;
    if (r === "G") s.won++; else if (r === "P") s.lost++; else s.drawn++;
  }
  return { ...s, points: s.won * 3 + s.drawn };
}

function Hidden({ teamId, path }: { teamId: string; path: string }) {
  return (<><input type="hidden" name="team_id" value={teamId} /><input type="hidden" name="path" value={path} /></>);
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2 text-center">
      <div className="text-xl font-semibold">{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}

export default async function TeamPage({ params, searchParams }: { params: Promise<{ season: string; team: string }>; searchParams: Promise<{ tab?: string; div?: string }> }) {
  const { season, team: teamId } = await params;
  const { tab: rawTab, div } = await searchParams;
  const tab = TABS.find(([key]) => key === rawTab)?.[0] ?? "equipo";
  const path = `/${season}/${teamId}`;
  const admin = await isAdmin();
  const team = await db.from("teams").select("name, club_name, seasons(name)").eq("id", teamId).eq("season_id", season).maybeSingle().overrideTypes<{ name: string; club_name: string | null; seasons: { name: string } | null }, { merge: false }>();
  if (!team.data) notFound();

  const [players, matches, totals] = await Promise.all([
    db.from("players").select("id,name,shirt_number").eq("team_id", teamId).order("shirt_number"),
    db.from("matches").select("id,phase,round,rest,is_home,played_on,goals_for,goals_against,rivals(name)").eq("team_id", teamId).order("phase").order("round").overrideTypes<Match[], { merge: false }>(),
    db.from("player_totals").select("*").eq("team_id", teamId).order("total_goals", { ascending: false }),
  ]);
  const playerRows = must<Player[]>(players);
  const matchRows = must<Match[]>(matches);
  const totalRows = must<Totals[]>(totals);
  const ids = matchRows.map((m) => m.id);
  const [goals, absences] = await Promise.all([
    db.from("goals").select("match_id,player_id,goals").in("match_id", ids),
    db.from("unavailable").select("match_id,player_id,reason").in("match_id", ids),
  ]);
  const goalRows = must<Goal[]>(goals);
  const absenceRows = must<Absence[]>(absences);

  const club = team.data.club_name ?? team.data.name;
  const label = (m: Match) => `${m.phase === "league" ? "J" : "P"}${m.round} ${m.rest ? "Descansa" : (m.rivals?.name ?? "?")}`;
  const playable = matchRows.filter((m) => !m.rest);
  const goalOf = new Map(goalRows.map((g): [string, number] => [`${g.match_id}:${g.player_id}`, g.goals]));
  const absent = new Set(absenceRows.map((a) => `${a.match_id}:${a.player_id}`));
  const scored = new Map<string, number>();
  for (const g of goalRows) scored.set(g.match_id, (scored.get(g.match_id) ?? 0) + g.goals);
  const playerName = new Map(playerRows.map((p): [string, string] => [p.id, `${p.shirt_number} ${p.name}`]));
  const matchLabel = new Map(matchRows.map((m): [string, string] => [m.id, label(m)]));
  const sum = (key: keyof Totals) => totalRows.reduce((acc, t) => acc + (t[key] as number), 0);
  // the goals form opens on the last match that already has goals
  const lastWithGoals = [...playable].reverse().find((m) => scored.has(m.id))?.id;
  const matchOrder = new Map(matchRows.map((m, i): [string, number] => [m.id, i]));
  const absencesByRound = [...absenceRows].sort(
    (a, b) => matchOrder.get(a.match_id)! - matchOrder.get(b.match_id)! ||
      playerName.get(a.player_id)!.localeCompare(playerName.get(b.player_id)!, "es", { numeric: true }),
  );

  const h = <Hidden teamId={teamId} path={path} />;
  const matchSelect = (defaultId?: string) => (
    <select name="match_id" required defaultValue={defaultId} className={input}>
      {playable.map((m) => <option key={m.id} value={m.id}>{label(m)}</option>)}
    </select>
  );
  const playerSelect = (
    <select name="player_id" required className={input}>
      {playerRows.map((p) => <option key={p.id} value={p.id}>{p.shirt_number} {p.name}</option>)}
    </select>
  );

  return (
    <main>
      <p className="text-sm text-slate-500">
        <Link href="/" className="text-blue-700 hover:underline">Temporadas</Link> / <Link href={`/${season}`} className="text-blue-700 hover:underline">{team.data.seasons?.name}</Link>
      </p>
      <h1 className="mb-4 text-2xl font-semibold">{team.data.name}</h1>
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map(([key, text]) => (
          <Link key={key} href={`${path}?tab=${key}`} className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium ${key === tab ? "border-blue-700 text-blue-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {text}
          </Link>
        ))}
      </nav>

      {tab === "equipo" && (
        <section className={card}>
          <h2 className="mb-3 text-lg font-semibold">Plantilla ({playerRows.length})</h2>
          {admin && (
            <form action={act.addPlayer} className="mb-4 flex flex-wrap gap-2">
              {h}
              <input name="shirt_number" type="number" required placeholder="Dorsal" className={`${input} w-24`} />
              <input name="name" required placeholder="Nombre" className={`${input} min-w-48 flex-1`} />
              <button className={button}>Añadir jugador</button>
            </form>
          )}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full"><thead><tr><th className={th}>Dorsal</th><th className={th}>Jugador</th>{admin && <th className={th}></th>}</tr></thead>
              <tbody>
                {playerRows.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className={`${td} w-24 font-medium`}>{p.shirt_number}</td>
                    <td className={td}>{p.name}</td>
                    {admin && (
                      <td className={`${td} w-24 text-right`}>
                        <form action={act.removePlayer}>{h}<input type="hidden" name="id" value={p.id} /><button className={linkDanger}>Borrar</button></form>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "goles" && (
        <div className="space-y-6">
          {admin && (
            <section className={card}>
              <h2 className="mb-3 text-lg font-semibold">Anotar goles</h2>
              <form action={act.setGoals} className="flex flex-wrap gap-2">
                {h}{matchSelect(lastWithGoals)}{playerSelect}
                <input name="goals" type="number" min={0} required placeholder="Goles" className={`${input} w-24`} />
                <button className={button}>Guardar goles</button>
              </form>
              <p className="mt-2 text-xs text-slate-500">Pon 0 para borrar los goles de un jugador en ese partido.</p>
            </section>
          )}
          <section className={card}>
            <h2 className="mb-3 text-lg font-semibold">Goles por partido</h2>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="border-collapse">
                <thead><tr><th className={`${th} sticky left-0`}>Jugador</th>{playable.map((m) => <th key={m.id} title={label(m)} className={`${th} text-center`}>{m.phase === "league" ? "J" : "P"}{m.round}</th>)}</tr></thead>
                <tbody>
                  {playerRows.map((p) => (
                    <tr key={p.id}>
                      <td className={`${td} sticky left-0 bg-white whitespace-nowrap`}>{playerName.get(p.id)}</td>
                      {playable.map((m) => {
                        const key = `${m.id}:${p.id}`;
                        const g = goalOf.get(key);
                        const tone = absent.has(key) ? (g ? "bg-red-100" : "bg-amber-100") : g ? "font-semibold text-blue-800" : "";
                        return <td key={m.id} title={absent.has(key) ? "Desconvocado" : undefined} className={`${td} text-center ${tone}`}>{g ?? ""}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-semibold">
                    <td className={`${td} sticky left-0 bg-slate-50 whitespace-nowrap`}>Goles puestos</td>
                    {playable.map((m) => {
                      const n = scored.get(m.id) ?? 0;
                      const bad = m.goals_for !== null && n !== m.goals_for;
                      return <td key={m.id} className={`${td} text-center ${bad ? "bg-amber-100 text-amber-800" : ""}`}>{n}</td>;
                    })}
                  </tr>
                  <tr className="text-slate-500">
                    <td className={`${td} sticky left-0 bg-white whitespace-nowrap`}>Según marcador</td>
                    {playable.map((m) => <td key={m.id} className={`${td} text-center`}>{m.goals_for ?? "-"}</td>)}
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
          <section className={card}>
            <h2 className="mb-3 text-lg font-semibold">Goleadores</h2>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full">
                <thead><tr>{["Jugador", "Liga", "Segunda fase", "Total"].map((t) => <th key={t} className={th}>{t}</th>)}</tr></thead>
                <tbody>
                  {totalRows.map((t) => (
                    <tr key={t.player_id} className="hover:bg-slate-50">
                      <td className={td}>{t.shirt_number} {t.name}</td><td className={td}>{t.league_goals}</td>
                      <td className={td}>{t.second_phase_goals}</td><td className={`${td} font-semibold`}>{t.total_goals}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-semibold">
                    <td className={td}>Total equipo</td><td className={td}>{sum("league_goals")}</td>
                    <td className={td}>{sum("second_phase_goals")}</td><td className={td}>{sum("total_goals")}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === "liga" && (
        <div className="space-y-6">
          {admin && (
            <details className={card}>
              <summary className="cursor-pointer text-sm font-medium text-blue-800">Añadir partido</summary>
              <form action={act.addMatch} className="mt-3 flex flex-wrap gap-2">
                {h}
                <select name="phase" className={input}>{PHASES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                <input name="round" type="number" min={1} required placeholder="Jornada" className={`${input} w-28`} />
                <input name="played_on" type="date" className={input} />
                <select name="is_home" className={input}><option value="true">Local</option><option value="false">Visitante</option></select>
                <select name="leg" className={input}><option value="">Sin ida/vuelta</option><option value="first">Ida</option><option value="second">Vuelta</option></select>
                <input name="rival" placeholder="Rival" className={`${input} min-w-48 flex-1`} />
                <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="rest" /> Descansa</label>
                <button className={button}>Añadir</button>
              </form>
            </details>
          )}
          {PHASES.map(([phase, title]) => {
            const rows = matchRows.filter((m) => m.phase === phase);
            const s = summary(rows);
            return (
              <section key={phase} className={card}>
                <h2 className="mb-3 text-lg font-semibold">{title}</h2>
                <div className="mb-4 grid grid-cols-4 gap-2 sm:grid-cols-7">
                  <Stat label="PJ" value={s.played} /><Stat label="G" value={s.won} /><Stat label="E" value={s.drawn} />
                  <Stat label="P" value={s.lost} /><Stat label="GF" value={s.gf} /><Stat label="GC" value={s.ga} /><Stat label="Puntos" value={s.points} />
                </div>
                {rows.length === 0 ? <p className="text-sm text-slate-500">Sin partidos todavía.</p> : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full">
                      <thead><tr>{["Jor.", "Fecha", "Local", "Marcador", "Visitante", "", "", ""].map((t, i) => <th key={i} className={th}>{t}</th>)}</tr></thead>
                      <tbody>
                        {rows.map((m) => {
                          const r = outcome(m);
                          const mismatch = m.goals_for !== null && (scored.get(m.id) ?? 0) !== m.goals_for;
                          const away = m.is_home === false;
                          const rival = m.rivals?.name;
                          return (
                            <tr key={m.id} className={m.rest ? "text-slate-400" : "hover:bg-slate-50"}>
                              <td className={`${td} w-14 font-medium`}>{m.round}</td>
                              <td className={`${td} w-24 whitespace-nowrap text-slate-500`}>{fmtDate(m.played_on)}</td>
                              <td className={`${td} text-right ${!m.rest && !away ? "font-semibold" : ""}`}>{m.rest ? "Descansa" : away ? rival : club}</td>
                              <td className={`${td} text-center`}>
                                {m.rest ? null : admin ? (
                                  <form action={act.setResult} className="flex items-center justify-center gap-1.5">
                                    {h}<input type="hidden" name="match_id" value={m.id} />
                                    <input name="left" type="number" min={0} defaultValue={(away ? m.goals_against : m.goals_for) ?? ""} className={`${input} w-16`} />
                                    <span className="text-slate-400">-</span>
                                    <input name="right" type="number" min={0} defaultValue={(away ? m.goals_for : m.goals_against) ?? ""} className={`${input} w-16`} />
                                    <button className={button}>Guardar</button>
                                  </form>
                                ) : (
                                  <span className="font-semibold">{m.goals_for === null ? "-" : `${away ? m.goals_against : m.goals_for} - ${away ? m.goals_for : m.goals_against}`}</span>
                                )}
                              </td>
                              <td className={`${td} ${!m.rest && away ? "font-semibold" : ""}`}>{m.rest ? "" : away ? club : rival}</td>
                              <td className={`${td} w-12`}>{r && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[r]}`}>{r}</span>}</td>
                              <td className={`${td} text-xs text-amber-700`}>{mismatch ? `Goles de jugadores: ${scored.get(m.id) ?? 0}` : ""}</td>
                              <td className={`${td} w-40 text-right`}>
                                {admin && (
                                  <div className="flex justify-end gap-3">
                                    {!m.rest && <form action={act.setVenue}>{h}<input type="hidden" name="id" value={m.id} /><button className="text-sm text-slate-500 hover:underline">Cambiar local</button></form>}
                                    <form action={act.removeMatch}>{h}<input type="hidden" name="id" value={m.id} /><button className={linkDanger}>Borrar</button></form>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {tab === "desconvocados" && (
        <section className={card}>
          <h2 className="mb-3 text-lg font-semibold">Desconvocados ({absenceRows.length})</h2>
          {admin && (
            <form action={act.addUnavailable} className="mb-4 flex flex-wrap gap-2">
              {h}{matchSelect()}{playerSelect}
              <input name="reason" placeholder="Motivo (opcional)" className={`${input} min-w-48 flex-1`} />
              <button className={button}>Añadir desconvocado</button>
            </form>
          )}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full">
              <thead><tr>{["Jugador", "Partido", "Motivo", ""].map((t, i) => <th key={i} className={th}>{t}</th>)}</tr></thead>
              <tbody>
                {absencesByRound.map((a) => (
                  <tr key={`${a.match_id}:${a.player_id}`} className="hover:bg-slate-50">
                    <td className={td}>{playerName.get(a.player_id)}</td>
                    <td className={td}>{matchLabel.get(a.match_id)}</td>
                    <td className={td}>{a.reason}</td>
                    <td className={`${td} w-24 text-right`}>
                      {admin && (
                        <form action={act.removeUnavailable}>
                          {h}<input type="hidden" name="match_id" value={a.match_id} /><input type="hidden" name="player_id" value={a.player_id} />
                          <button className={linkDanger}>Quitar</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "clasificaciones" && <StandingsTab teamId={teamId} path={path} divId={div} admin={admin} />}
    </main>
  );
}
