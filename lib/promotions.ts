import type { OutcomeKind, Zone } from "./standings";

export type Outcome = { kind: OutcomeKind; note?: string };
export type EntryInfo = { id: string; clubId: string; position: number; played: number | null; points: number | null };
export type DivisionInfo = { name: string; level: number; zones: Zone[]; wildcards: number; groups: { entries: EntryInfo[] }[] };

const LOWEST_LEVEL = 5;
const inZone = (zones: Zone[], kind: Zone["kind"], position: number) =>
  zones.some((z) => z.kind === kind && position >= z.from && position <= z.to);
const spots = (zones: Zone[], kind: Zone["kind"]) =>
  zones.filter((z) => z.kind === kind).reduce((n, z) => n + z.to - z.from + 1, 0);

/** Points per game played, or null while played or points are missing. */
export const pointsPerGame = (e: { played: number | null; points: number | null }) =>
  e.played && e.points !== null ? e.points / e.played : null;
export const formatAverage = (n: number) => n.toFixed(2).replace(".", ",");

/**
 * Projects promotions and relegations from the current order of every group.
 * - A club cannot promote a team into a category where it already keeps another team: the spot goes to the next team that can.
 * - When a team relegates into a category where its club already has a team, that team relegates as well,
 *   even if it finishes in a promotion place, and the rule repeats down the categories.
 * - Where `wildcards` is set, the best teams (points per game) of the position after the next-phase places also go through.
 * Levels are processed from the top so each one knows which clubs end up in the level above.
 */
export function computeOutcomes(divisions: DivisionInfo[]): Map<string, Outcome> {
  const out = new Map<string, Outcome>();
  const levels = [...new Set(divisions.map((d) => d.level))].sort((a, b) => a - b);
  const levelName = new Map<number, string>();
  for (const d of divisions) if (!levelName.has(d.level)) levelName.set(d.level, d.name);

  let incoming = new Set<string>(); // clubs arriving at this level from the level above
  let above = new Set<string>(); // clubs that keep or receive a team at the level above
  for (const level of levels) {
    const divs = divisions.filter((d) => d.level === level);
    const here = levelName.get(level);
    const upper = levelName.get(level - 1) ?? "la categoría superior";
    const canFall = level < LOWEST_LEVEL;

    // teams whose club sends another team down to this level
    const forced = new Set<string>();
    for (const d of divs) for (const g of d.groups) for (const e of g.entries) if (incoming.has(e.clubId)) forced.add(e.id);

    const promoted = new Set<string>();
    const taken = new Set<string>();
    for (const d of divs) {
      const promoSpots = spots(d.zones, "promotion");
      const playoffSpots = spots(d.zones, "playoff");
      if (level === levels[0] || promoSpots + playoffSpots === 0) continue;
      for (const g of d.groups) {
        let promo = 0;
        let playoff = 0;
        for (const e of g.entries) {
          if (inZone(d.zones, "relegation", e.position) || (promo >= promoSpots && playoff >= playoffSpots)) break;
          if (forced.has(e.id) && canFall) continue; // marked below as forced relegation
          const reason = forced.has(e.id) ? `Su club desciende a ${here}`
            : above.has(e.clubId) ? `Ya tiene equipo en ${upper}`
            : taken.has(e.clubId) ? "Ya asciende otro equipo del club" : null;
          if (reason) {
            if (inZone(d.zones, "promotion", e.position) || inZone(d.zones, "playoff", e.position)) out.set(e.id, { kind: "blocked", note: reason });
            continue;
          }
          if (promo < promoSpots) {
            promo++;
            promoted.add(e.id);
            taken.add(e.clubId);
            out.set(e.id, { kind: "promotion", note: inZone(d.zones, "promotion", e.position) ? undefined : "Asciende por plaza liberada" });
          } else {
            playoff++;
            out.set(e.id, { kind: "playoff", note: inZone(d.zones, "playoff", e.position) ? undefined : "Juega play off por plaza liberada" });
          }
        }
      }
    }

    // for teams that go through to a next phase: could they also promote?
    const promotionNote = (clubId: string) =>
      incoming.has(clubId) ? `no puede ascender: su club desciende a ${here}`
      : above.has(clubId) ? `no puede ascender: ya tiene equipo en ${upper}`
      : `podría ascender a ${upper}`;

    const relegated = new Set<string>();
    const staying = new Set<string>(incoming);
    for (const d of divs) {
      for (const g of d.groups) {
        for (const e of g.entries) {
          if (inZone(d.zones, "relegation", e.position)) {
            out.set(e.id, { kind: "relegation" });
            relegated.add(e.clubId);
          } else if (canFall && forced.has(e.id)) {
            const wouldGoUp = inZone(d.zones, "promotion", e.position) || inZone(d.zones, "playoff", e.position);
            out.set(e.id, { kind: "forced_relegation", note: `${wouldGoUp ? "Baja aunque quede en puesto de ascenso" : "Baja también"}: otro equipo del club desciende a ${here}` });
            relegated.add(e.clubId);
          } else {
            if (!promoted.has(e.id)) staying.add(e.clubId);
            if (!out.has(e.id) && inZone(d.zones, "next_phase", e.position)) out.set(e.id, { kind: "next_phase", note: promotionNote(e.clubId) });
          }
        }
      }
    }

    // best teams of the position after the next-phase places, by points per game played
    for (const d of divs) {
      if (d.wildcards <= 0) continue;
      const position = Math.max(0, ...d.zones.filter((z) => z.kind === "next_phase").map((z) => z.to)) + 1;
      const candidates = d.groups.flatMap((g) => g.entries.filter((e) => e.position === position));
      const ranked = candidates.flatMap((e) => { const avg = pointsPerGame(e); return avg === null ? [] : [{ e, avg }]; })
        .sort((a, b) => b.avg - a.avg || (b.e.points ?? 0) - (a.e.points ?? 0));
      for (const e of candidates) if (pointsPerGame(e) === null) out.set(e.id, { kind: "none", note: "faltan partidos jugados y puntos" });
      ranked.forEach(({ e, avg }, i) => {
        const average = `${formatAverage(avg)} pts/partido`;
        out.set(e.id, i < d.wildcards
          ? { kind: "next_phase", note: `mejor ${position}º, ${average}; ${promotionNote(e.clubId)}` }
          : { kind: "none", note: `media ${average}` });
      });
    }

    above = staying;
    incoming = relegated;
  }
  return out;
}
