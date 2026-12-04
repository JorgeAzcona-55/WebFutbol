"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db, must } from "@/lib/db";
import { num, str } from "@/lib/form";

const refresh = (fd: FormData) => revalidatePath(str(fd, "path"));

export async function addPlayer(fd: FormData) {
  await requireAdmin();
  must(await db.from("players").insert({ team_id: str(fd, "team_id"), name: str(fd, "name"), shirt_number: num(fd, "shirt_number") }));
  refresh(fd);
}

export async function removePlayer(fd: FormData) {
  await requireAdmin();
  must(await db.from("players").delete().eq("id", str(fd, "id")));
  refresh(fd);
}

export async function addMatch(fd: FormData) {
  await requireAdmin();
  const team_id = str(fd, "team_id");
  const phase = str(fd, "phase");
  const rest = fd.get("rest") === "on";
  let rival_id: string | null = null;
  if (!rest) {
    const rival = must<{ id: string }>(
      await db.from("rivals").upsert({ team_id, phase, name: str(fd, "rival") }, { onConflict: "team_id,phase,name" }).select("id").single(),
    );
    rival_id = rival.id;
  }
  must(await db.from("matches").insert({
    team_id, phase, round: num(fd, "round"), leg: str(fd, "leg") || null,
    played_on: str(fd, "played_on") || null, is_home: rest ? null : str(fd, "is_home") !== "false", rest, rival_id,
  }));
  refresh(fd);
}

export async function removeMatch(fd: FormData) {
  await requireAdmin();
  must(await db.from("matches").delete().eq("id", str(fd, "id")));
  refresh(fd);
}

// The form shows home on the left and away on the right; the database keeps our goals as goals_for.
export async function setResult(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "match_id");
  const { is_home } = must<{ is_home: boolean | null }>(await db.from("matches").select("is_home").eq("id", id).single());
  const value = (key: string) => (str(fd, key) === "" ? null : num(fd, key));
  const left = value("left");
  const right = value("right");
  const away = is_home === false;
  must(await db.from("matches").update({ goals_for: away ? right : left, goals_against: away ? left : right }).eq("id", id));
  refresh(fd);
}

// Flipping the venue keeps the score as displayed, so our goals and theirs swap.
export async function setVenue(fd: FormData) {
  await requireAdmin();
  const id = str(fd, "id");
  const m = must<{ is_home: boolean | null; goals_for: number | null; goals_against: number | null }>(
    await db.from("matches").select("is_home,goals_for,goals_against").eq("id", id).single(),
  );
  must(await db.from("matches").update({ is_home: m.is_home === false, goals_for: m.goals_against, goals_against: m.goals_for }).eq("id", id));
  refresh(fd);
}

export async function setGoals(fd: FormData) {
  await requireAdmin();
  const key = { match_id: str(fd, "match_id"), player_id: str(fd, "player_id") };
  const goals = num(fd, "goals");
  if (goals > 0) must(await db.from("goals").upsert({ ...key, goals }, { onConflict: "match_id,player_id" }));
  else must(await db.from("goals").delete().match(key));
  refresh(fd);
}

export async function addUnavailable(fd: FormData) {
  await requireAdmin();
  must(await db.from("unavailable").upsert(
    { match_id: str(fd, "match_id"), player_id: str(fd, "player_id"), reason: str(fd, "reason") || null },
    { onConflict: "match_id,player_id" },
  ));
  refresh(fd);
}

export async function removeUnavailable(fd: FormData) {
  await requireAdmin();
  must(await db.from("unavailable").delete().match({ match_id: str(fd, "match_id"), player_id: str(fd, "player_id") }));
  refresh(fd);
}
