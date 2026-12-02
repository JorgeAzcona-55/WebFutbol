import type { SupabaseClient } from "@supabase/supabase-js";
import { must } from "./must";
import { DIVISIONS, clubKey } from "./standings";

export type ParsedGroup = { division: string; group: string; clubs: string[] };

const SMALL_WORDS = new Set(["de", "del", "la", "el", "los", "las", "y"]);
const accents = (s: string) => (s.normalize("NFC").match(/[^\x00-\x7F]/g) ?? []).length;

function tidy(name: string) {
  return name.split(" ").map((w, i) => {
    if (w.length > 1 && w === w.toUpperCase() && /\p{L}/u.test(w)) return w;
    if (i > 0 && SMALL_WORDS.has(w.toLowerCase())) return w.toLowerCase();
    const at = w.search(/\p{L}/u);
    return at < 0 ? w : w.slice(0, at) + w[at].toUpperCase() + w.slice(at + 1);
  }).join(" ");
}

function headerDivision(header: string) {
  const h = clubKey(header);
  if (/segunda/.test(h)) return /fase/.test(h) ? "Segunda (segunda fase)" : "Segunda";
  if (/dhi|honor/.test(h)) return "División de Honor";
  if (/autonom/.test(h)) return "Autonómica";
  if (/preferente/.test(h)) return "Preferente";
  if (/primera/.test(h)) return "Primera";
  return null;
}

/** One block per group separated by a blank line: a title line, then the clubs from 1st to last. */
export function parseStandings(text: string): ParsedGroup[] {
  const blocks = text.split(/\r?\n\s*\r?\n/)
    .map((b) => b.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean))
    .filter((b) => b.length > 1);
  // the same club written in different ways (La unión / La union) keeps the version with more accents
  const best = new Map<string, string>();
  for (const [, ...names] of blocks) {
    for (const n of names) {
      const current = best.get(clubKey(n));
      if (current === undefined || accents(n) > accents(current)) best.set(clubKey(n), n);
    }
  }
  const seen = new Set<string>();
  return blocks.map(([header, ...names]) => {
    const division = headerDivision(header);
    if (!division) throw new Error(`Categoría no reconocida: "${header}"`);
    let number = Number(/grupo\s*(\d+)/i.exec(header)?.[1] ?? 1);
    while (seen.has(`${division}|${number}`)) number++; // a repeated title becomes the next group
    seen.add(`${division}|${number}`);
    const keys = names.map(clubKey);
    const repeated = keys.find((k, i) => keys.indexOf(k) !== i);
    if (repeated) throw new Error(`Equipo repetido en ${division} Grupo ${number}: "${repeated}"`);
    return { division, group: `Grupo ${number}`, clubs: keys.map((k) => tidy(best.get(k)!)) };
  });
}

export async function ensureDivisions(db: SupabaseClient, teamId: string) {
  const have = new Set(must<{ name: string }[]>(await db.from("divisions").select("name").eq("team_id", teamId)).map((d) => d.name));
  const missing = DIVISIONS.filter((d) => !have.has(d.name));
  if (missing.length === 0) return;
  const created = must<{ id: string; name: string }[]>(
    await db.from("divisions").insert(
      missing.map((d) => ({ team_id: teamId, name: d.name, sort: DIVISIONS.indexOf(d) + 1, level: d.level, zones: d.zones, wildcards: d.wildcards })),
    ).select("id,name"),
  );
  const groups = created.flatMap((d) =>
    Array.from({ length: DIVISIONS.find((x) => x.name === d.name)!.groups }, (_, i) => ({ division_id: d.id, name: `Grupo ${i + 1}` })),
  );
  if (groups.length) must(await db.from("division_groups").insert(groups));
}

/** Replaces the standings of every group in the text, creating the categories if needed. */
export async function loadStandings(db: SupabaseClient, teamId: string, parsed: ParsedGroup[]) {
  await ensureDivisions(db, teamId);
  const divisions = must<{ id: string; name: string }[]>(await db.from("divisions").select("id,name").eq("team_id", teamId));
  for (const p of parsed) {
    const division = divisions.find((d) => d.name === p.division)!;
    const groups = must<{ id: string; name: string }[]>(await db.from("division_groups").select("id,name").eq("division_id", division.id));
    const group = groups.find((g) => g.name === p.group)
      ?? must<{ id: string }>(await db.from("division_groups").insert({ division_id: division.id, name: p.group }).select("id").single());
    await addClubsToGroup(db, group.id, p.clubs, true);
  }
}

/** Adds clubs to the end of a group (or replaces the group); a club is the same whatever its spelling. */
export async function addClubsToGroup(db: SupabaseClient, groupId: string, names: string[], replace = false) {
  const unique = new Map<string, string>();
  for (const n of names) if (!unique.has(clubKey(n))) unique.set(clubKey(n), n);
  const keys = [...unique.keys()];
  if (keys.length === 0) return;
  must(await db.from("clubs").upsert(keys.map((key) => ({ key, name: unique.get(key)! })), { onConflict: "key", ignoreDuplicates: true }));
  const clubs = must<{ id: string; key: string }[]>(await db.from("clubs").select("id,key").in("key", keys));
  const idByKey = new Map(clubs.map((c): [string, string] => [c.key, c.id]));
  if (replace) must(await db.from("standings").delete().eq("group_id", groupId));
  const last = must<{ rank: number }[]>(await db.from("standings").select("rank").eq("group_id", groupId).order("rank", { ascending: false }).limit(1));
  const start = (last[0]?.rank ?? 0) + 1;
  must(await db.from("standings").upsert(
    keys.map((key, i) => ({ group_id: groupId, club_id: idByKey.get(key)!, rank: start + i })),
    { onConflict: "group_id,club_id", ignoreDuplicates: true },
  ));
}
