import { clubKey } from "./standings";

// Older categories first, so Infantil is shown to the left of Alevín.
const ORDER = ["Cadete", "Infantil", "Alevín", "Benjamín", "Prebenjamín"].map(clubKey);

export const categoryRank = (name: string) => {
  const i = ORDER.indexOf(clubKey(name));
  return i === -1 ? ORDER.length : i;
};
