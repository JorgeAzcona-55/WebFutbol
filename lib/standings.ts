export type ZoneKind = "promotion" | "playoff" | "relegation" | "next_phase";
export type Zone = { from: number; to: number; kind: ZoneKind };

export const KIND_LABEL: Record<ZoneKind, string> = {
  promotion: "Ascenso",
  playoff: "Play off",
  relegation: "Descenso",
  next_phase: "Pasa a segunda fase",
};

export const KIND_STYLE: Record<ZoneKind, string> = {
  promotion: "border-l-4 border-emerald-500 bg-emerald-50",
  playoff: "border-l-4 border-amber-500 bg-amber-50",
  relegation: "border-l-4 border-red-500 bg-red-50",
  next_phase: "border-l-4 border-blue-500 bg-blue-50",
};

export const zoneAt = (zones: Zone[], position: number) =>
  zones.find((z) => position >= z.from && position <= z.to)?.kind ?? null;

export const zoneRange = (z: Zone) => (z.from === z.to ? `${z.from}º` : `${z.from}º-${z.to}º`);

const RELEGATION: Zone = { from: 14, to: 16, kind: "relegation" };

// Infantil categories; wildcards = extra places for the best teams of a given position across groups.
export const DIVISIONS = [
  { name: "División de Honor", groups: 1, wildcards: 0, zones: [RELEGATION] },
  { name: "Autonómica", groups: 2, wildcards: 0, zones: [{ from: 1, to: 1, kind: "promotion" }, { from: 2, to: 3, kind: "playoff" }, RELEGATION] },
  { name: "Preferente", groups: 1, wildcards: 0, zones: [{ from: 1, to: 2, kind: "promotion" }, { from: 3, to: 3, kind: "playoff" }, RELEGATION] },
  { name: "Primera", groups: 2, wildcards: 0, zones: [{ from: 1, to: 1, kind: "promotion" }, { from: 2, to: 3, kind: "playoff" }, RELEGATION] },
  { name: "Segunda", groups: 10, wildcards: 2, zones: [{ from: 1, to: 3, kind: "next_phase" }] },
  { name: "Segunda (segunda fase)", groups: 4, wildcards: 0, zones: [{ from: 1, to: 1, kind: "promotion" }, { from: 2, to: 2, kind: "playoff" }] },
] satisfies { name: string; groups: number; wildcards: number; zones: Zone[] }[];
