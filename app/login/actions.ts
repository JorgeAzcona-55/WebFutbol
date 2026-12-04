"use server";

import { redirect } from "next/navigation";
import { endSession, startSession } from "@/lib/auth";
import { str } from "@/lib/form";

export async function login(fd: FormData) {
  await new Promise((resolve) => setTimeout(resolve, 700)); // slows down password guessing
  const error = await startSession(str(fd, "user"), String(fd.get("password") ?? ""));
  redirect(error ? `/login?error=${error}` : "/");
}

export async function logout() {
  await endSession();
  redirect("/");
}
