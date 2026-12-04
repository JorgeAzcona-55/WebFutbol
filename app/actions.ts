"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db, must } from "@/lib/db";

export async function createSeason(fd: FormData) {
  await requireAdmin();
  must(await db.from("seasons").insert({ name: String(fd.get("name")).trim() }));
  revalidatePath("/");
}

export async function createTeam(fd: FormData) {
  await requireAdmin();
  const seasonId = String(fd.get("season_id"));
  must(await db.from("teams").insert({ season_id: seasonId, name: String(fd.get("name")).trim() }));
  revalidatePath(`/${seasonId}`);
}
