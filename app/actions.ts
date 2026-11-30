"use server";

import { revalidatePath } from "next/cache";
import { db, must } from "@/lib/db";

export async function createSeason(fd: FormData) {
  must(await db.from("seasons").insert({ name: String(fd.get("name")).trim() }));
  revalidatePath("/");
}

export async function createTeam(fd: FormData) {
  const seasonId = String(fd.get("season_id"));
  must(await db.from("teams").insert({ season_id: seasonId, name: String(fd.get("name")).trim() }));
  revalidatePath(`/${seasonId}`);
}
