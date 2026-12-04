export type ZoneKind = "promotion" | "playoff" | "relegation" | "next_phase";
export type OutcomeKind = ZoneKind | "forced_relegation" | "blocked" | "none";
export type Zone = { from: number; to: number; kind: ZoneKind };

export const KIND_LABEL: Record<OutcomeKind, string> = {
  promotion: "Ascenso",
  playoff: "Play off",
  relegation: "Descenso",
  next_phase: "Pasa a segunda fase",
  forced_relegation: "Desciende por cascada",
  blocked: "No puede ascender",
  none: "",
};

// row = background and left border; badge = solid colour for the position number
export const KIND_STYLE: Record<OutcomeKind, { row: string; badge: string }> = {
  promotion: { row: "border-l-emerald-700 bg-emerald-300", badge: "bg-emerald-800 text-white" },
  playoff: { row: "border-l-amber-600 bg-amber-300", badge: "bg-amber-700 text-white" },
  relegation: { row: "border-l-red-700 bg-red-300", badge: "bg-red-800 text-white" },
  forced_relegation: { row: "border-l-rose-950 bg-rose-400", badge: "bg-rose-950 text-white" },
  blocked: { row: "border-l-slate-600 bg-slate-300", badge: "bg-slate-700 text-white" },
  next_phase: { row: "border-l-sky-700 bg-sky-300", badge: "bg-sky-800 text-white" },
  none: { row: "border-l-transparent bg-white", badge: "bg-slate-200 text-slate-700" },
};

export const zoneRange = (z: Zone) => (z.from === z.to ? `${z.from}º` : `${z.from}º-${z.to}º`);

// Same club = same key, whatever the capitals, accents, extra spaces or the words "de" / "del"
// (it must match the key calculated in supabase/schema.sql).
export const clubKey = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(de|del)\b/g, " ").replace(/\s+/g, " ").trim();

const RELEGATION: Zone = { from: 14, to: 16, kind: "relegation" };

// Infantil categories. level = competition level (1 is the top); wildcards = extra places for the best teams of a position across groups.
export const DIVISIONS = [
  { name: "División de Honor", level: 1, groups: 1, wildcards: 0, zones: [RELEGATION] },
  { name: "Autonómica", level: 2, groups: 2, wildcards: 0, zones: [{ from: 1, to: 1, kind: "promotion" }, { from: 2, to: 3, kind: "playoff" }, RELEGATION] },
  { name: "Preferente", level: 3, groups: 1, wildcards: 0, zones: [{ from: 1, to: 2, kind: "promotion" }, { from: 3, to: 3, kind: "playoff" }, RELEGATION] },
  { name: "Primera", level: 4, groups: 2, wildcards: 0, zones: [{ from: 1, to: 1, kind: "promotion" }, { from: 2, to: 3, kind: "playoff" }, RELEGATION] },
  { name: "Segunda", level: 5, groups: 10, wildcards: 2, zones: [{ from: 1, to: 3, kind: "next_phase" }] },
  { name: "Segunda (segunda fase)", level: 5, groups: 4, wildcards: 0, zones: [{ from: 1, to: 1, kind: "promotion" }, { from: 2, to: 2, kind: "playoff" }] },
] satisfies { name: string; level: number; groups: number; wildcards: number; zones: Zone[] }[];
