import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session-token";
import { getUserById } from "@/lib/db/queries";
import type { UserSummary } from "@/lib/types";

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error(
      "SESSION_SECRET is not set. Add it to .env (see .env.example).",
    );
  }
  return secret;
}

export function createSessionToken(user: {
  id: string;
  role: SessionPayload["role"];
}): string {
  return signSessionToken(
    {
      uid: user.id,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    },
    getSecret(),
  );
}

export async function setSessionCookie(user: {
  id: string;
  role: SessionPayload["role"];
}): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, createSessionToken(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
}

/**
 * Resolves the signed-in user from the cookie and confirms they still exist
 * in the database. Returns null when there is no valid session.
 */
export async function getSessionUser(): Promise<UserSummary | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const payload = verifySessionToken(token, getSecret());
  if (!payload) return null;
  const user = await getUserById(payload.uid);
  if (!user) return null;
  // Role is re-read from the database, not trusted from the token alone.
  if (user.role !== payload.role) return null;
  return user;
}

/**
 * True when the request is signed in as a manager. API routes use this to
 * answer 401 instead of redirecting like requireManager does.
 */
export async function isManagerSession(): Promise<boolean> {
  const user = await getSessionUser();
  return Boolean(user && user.role === "manager");
}

export async function requireUser(): Promise<UserSummary> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireManager(): Promise<UserSummary> {
  const user = await requireUser();
  if (user.role !== "manager") redirect("/me");
  return user;
}

export async function requireEmployee(): Promise<UserSummary> {
  const user = await requireUser();
  if (user.role !== "employee") redirect("/manager");
  return user;
}
