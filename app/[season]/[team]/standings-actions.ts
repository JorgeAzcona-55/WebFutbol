"use server";

import { revalidatePath } from "next/cache";
import { db, must } from "@/lib/db";
import { str } from "@/lib/form";
import { addClubsToGroup, ensureDivisions, loadStandings, parseStandings } from "@/lib/standings-load";

const CREST_TYPES = ["image/png", "image/jpeg", "image/webp"];
const CREST_MAX_BYTES = 900_000;

export async function seedDivisions(fd: FormData) {
  await ensureDivisions(db, str(fd, "team_id"));
  revalidatePath(str(fd, "path"));
}

export async function importStandings(fd: FormData) {
  await loadStandings(db, str(fd, "team_id"), parseStandings(String(fd.get("text") ?? "")));
  revalidatePath(str(fd, "path"));
}

export async function addGroup(fd: FormData) {
  const division_id = str(fd, "division_id");
  const existing = must<{ id: string }[]>(await db.from("division_groups").select("id").eq("division_id", division_id));
  must(await db.from("division_groups").insert({ division_id, name: `Grupo ${existing.length + 1}` }));
  revalidatePath(str(fd, "path"));
}

// One club per line, in classification order; clubs already in the group are skipped.
export async function addClubs(fd: FormData) {
  await addClubsToGroup(db, str(fd, "group_id"), String(fd.get("names") ?? "").split("\n").map((n) => n.trim()).filter(Boolean));
  revalidatePath(str(fd, "path"));
}

export async function reorderGroup(groupId: string, ids: string[], path: string) {
  must(await db.rpc("reorder_group", { p_group: groupId, p_ids: ids }));
  revalidatePath(path);
}

export async function removeStanding(id: string, path: string) {
  must(await db.from("standings").delete().eq("id", id));
  revalidatePath(path);
}

export async function updateStat(id: string, field: "played" | "points", value: number | null, path: string) {
  if (field !== "played" && field !== "points") throw new Error("Invalid field");
  if (value !== null && !Number.isInteger(value)) throw new Error("Invalid value");
  must(await db.from("standings").update({ [field]: value }).eq("id", id));
  revalidatePath(path);
}

export async function toggleWildcard(id: string, path: string) {
  const row = must<{ wildcard: boolean }>(await db.from("standings").select("wildcard").eq("id", id).single());
  must(await db.from("standings").update({ wildcard: !row.wildcard }).eq("id", id));
  revalidatePath(path);
}

export async function uploadCrest(fd: FormData) {
  const clubId = str(fd, "club_id");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return;
  if (!CREST_TYPES.includes(file.type) || file.size > CREST_MAX_BYTES) throw new Error("Escudo no válido: PNG, JPG o WEBP de menos de 900 KB");
  const objectPath = `${clubId}.${file.type.split("/")[1]}`;
  const bucket = db.storage.from("crests");
  const uploaded = await bucket.upload(objectPath, file, { upsert: true, contentType: file.type });
  if (uploaded.error) throw new Error(uploaded.error.message);
  const url = `${bucket.getPublicUrl(objectPath).data.publicUrl}?v=${Date.now()}`;
  must(await db.from("clubs").update({ crest_url: url }).eq("id", clubId));
  revalidatePath(str(fd, "path"));
}
