import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db, schema } from "../db";

/**
 * Web sign-in without passwords: the bot sends a signed one-time link
 * (`/web` in Telegram); opening it sets a signed session cookie.
 * Tokens are HMAC-signed JSON, so no session table is needed. Used login
 * nonces are recorded in `settings` to make each link single-use.
 */

export const SESSION_COOKIE = "cp_session";
export const LOGIN_TTL_MS = 15 * 60_000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60_000;

type Sealed = { k: "login" | "session"; p: number; e: number; n?: string };

function secret(): string {
  const s = process.env.WEB_AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("WEB_AUTH_SECRET must be set (at least 32 characters).");
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function seal(data: Sealed): string {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function unseal(token: string | undefined, kind: Sealed["k"], now = Date.now()): Sealed | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as Sealed;
    if (data.k !== kind || typeof data.p !== "number" || data.e < now) return null;
    return data;
  } catch {
    return null;
  }
}

export function createLoginToken(personId: number, now = Date.now()): string {
  return seal({ k: "login", p: personId, e: now + LOGIN_TTL_MS, n: randomBytes(12).toString("base64url") });
}

/** Person id for a valid, unused login token; marks it used. */
export async function consumeLoginToken(token: string | undefined): Promise<number | null> {
  const data = unseal(token, "login");
  if (!data?.n) return null;
  const inserted = await db()
    .insert(schema.settings)
    .values({ key: `web-login:${data.n}`, value: { personId: data.p, usedAt: new Date().toISOString() } })
    .onConflictDoNothing()
    .returning();
  return inserted.length ? data.p : null;
}

export function createSessionToken(personId: number, now = Date.now()): string {
  return seal({ k: "session", p: personId, e: now + SESSION_TTL_MS });
}

export function sessionPersonId(token: string | undefined): number | null {
  return unseal(token, "session")?.p ?? null;
}

/** Public origin of the web app, for links sent by the bot. */
export function webBaseUrl(): string {
  const explicit = process.env.WEB_BASE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod) return `https://${prod}`;
  return "http://localhost:3000";
}

export function loginUrl(personId: number): string {
  return `${webBaseUrl()}/login/verify?t=${encodeURIComponent(createLoginToken(personId))}`;
}
