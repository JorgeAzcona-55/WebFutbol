import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE = "session";
const DAYS = 7;

// Credentials and the signing key live in environment variables, never in the code.
const sessionKey = () => {
  const secret = process.env.SESSION_SECRET;
  return secret && secret.length >= 32 ? new TextEncoder().encode(secret) : null;
};
const digest = (value: string) => createHash("sha256").update(value).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export async function isAdmin() {
  const key = sessionKey();
  const token = (await cookies()).get(COOKIE)?.value;
  if (!key || !token) return false;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return payload.role === "admin";
  } catch {
    return false;
  }
}

/** Every server action that changes data starts with this: hiding the buttons is not enough. */
export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("No autorizado");
}

/** Returns an error code ("config" or "invalid"), or null when the session was created. */
export async function startSession(user: string, password: string) {
  const key = sessionKey();
  const { ADMIN_USER, ADMIN_PASSWORD } = process.env;
  if (!key || !ADMIN_USER || !ADMIN_PASSWORD) return "config";
  if (!(same(user, ADMIN_USER) && same(password, ADMIN_PASSWORD))) return "invalid";
  const token = await new SignJWT({ role: "admin" }).setProtectedHeader({ alg: "HS256" }).setExpirationTime(`${DAYS}d`).sign(key);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 24 * 60 * 60,
  });
  return null;
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
