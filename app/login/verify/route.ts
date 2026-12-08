import { NextResponse, type NextRequest } from "next/server";
import { consumeLoginToken, createSessionToken, SESSION_COOKIE, SESSION_TTL_MS } from "../../../src/lib/web-auth";

export async function GET(req: NextRequest) {
  const personId = await consumeLoginToken(req.nextUrl.searchParams.get("t") ?? undefined);
  if (!personId) return NextResponse.redirect(new URL("/login?expired=1", req.url));
  const res = NextResponse.redirect(new URL("/", req.url));
  res.cookies.set(SESSION_COOKIE, createSessionToken(personId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
  return res;
}
