// Verifies that the key files have the expected content and that the dependencies are installed.
// Runs before `npm run dev` and `npm run build`, so a file pasted over another one is reported by name.
import { existsSync, readFileSync } from "node:fs";

const checks = [
  ["app/page.tsx", ["export default async function Home", "createSeason"]],
  ["app/actions.ts", ["export async function createSeason", "export async function createTeam"]],
  ["app/[season]/page.tsx", ["export default async function SeasonPage"]],
  ["app/[season]/[team]/page.tsx", ["export default async function TeamPage"]],
  ["app/[season]/[team]/actions.ts", ["export async function addPlayer", "export async function setVenue"]],
  ["app/[season]/[team]/standings.tsx", ["export default async function StandingsTab"]],
  ["app/[season]/[team]/standings-actions.ts", ["export async function reorderGroup", "export async function importStandings"]],
  ["app/[season]/[team]/standings-client.tsx", ["export default function SortableGroup"]],
  ["app/login/page.tsx", ["export default async function LoginPage"]],
  ["app/login/actions.ts", ["export async function login", "export async function logout"]],
  ["app/logo.tsx", ["export default function Logo"]],
  ["app/manifest.ts", ["export default function manifest"]],
  ["lib/auth.ts", ["export async function requireAdmin"]],
  ["lib/teams.ts", ["export const categoryRank"]],
  ["lib/db.ts", ["export const db"]],
  ["lib/promotions.ts", ["export function computeOutcomes"]],
  ["lib/standings-load.ts", ["export function parseStandings"]],
  ["lib/standings.ts", ["export const DIVISIONS"]],
];

const problems = [];
for (const [file, markers] of checks) {
  if (!existsSync(file)) {
    problems.push(`${file}: no existe`);
    continue;
  }
  const missing = markers.filter((m) => !readFileSync(file, "utf8").includes(m));
  if (missing.length) problems.push(`${file}: tiene el contenido de otro fichero (le falta "${missing[0]}")`);
}
if (!existsSync("node_modules/@dnd-kit/core") || !existsSync("node_modules/jose")) problems.push("Faltan dependencias: ejecuta npm install");

if (problems.length) {
  console.error(`\nRevisa esto antes de arrancar:\n- ${problems.join("\n- ")}\n\nCopia esos ficheros otra vez desde teams-web.zip.\n`);
  process.exit(1);
}
console.log("Ficheros comprobados: todo correcto");
