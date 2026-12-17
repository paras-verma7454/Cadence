import { createHmac, timingSafeEqual } from "node:crypto";
import type { Role } from "@/lib/types";

export const SESSION_COOKIE = "cadence_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

export interface SessionPayload {
  uid: string;
  role: Role;
  /** Expiry, seconds since epoch. */
  exp: number;
}

function hmac(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

/** Signs `{ uid, role, exp }` as `<payload>.<signature>`, both base64url. */
export function signSessionToken(
  payload: SessionPayload,
  secret: string,
): string {
  if (!secret) throw new Error("SESSION_SECRET is not configured.");
  const body = Buffer.from(
    JSON.stringify({ uid: payload.uid, role: payload.role, exp: payload.exp }),
    "utf8",
  ).toString("base64url");
  return `${body}.${hmac(body, secret)}`;
}

/**
 * Verifies signature and expiry. Returns null for anything malformed,
 * tampered, expired, or with an unknown role.
 */
export function verifySessionToken(
  token: string | undefined | null,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): SessionPayload | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;

  const expected = hmac(body, secret);
  const providedBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const { uid, role, exp } = parsed as Record<string, unknown>;
  if (typeof uid !== "string" || uid.length === 0) return null;
  if (role !== "manager" && role !== "employee") return null;
  if (typeof exp !== "number" || !Number.isFinite(exp)) return null;
  if (exp <= nowSeconds) return null;

  return { uid, role, exp };
}
