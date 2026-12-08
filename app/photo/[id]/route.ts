import { eq } from "drizzle-orm";
import { db, schema } from "../../../src/db";
import { currentPerson } from "../../_lib/session";

/** Streams a private check-in photo from Blob to a signed-in person. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await currentPerson())) return new Response("Unauthorized", { status: 401 });
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const [row] = await db().select({ path: schema.checkIns.photoPath }).from(schema.checkIns).where(eq(schema.checkIns.id, id));
  if (!row?.path) return new Response("Not found", { status: 404 });
  const { get } = await import("@vercel/blob");
  const blob = await get(row.path, { access: "private" });
  if (!blob) return new Response("Not found", { status: 404 });
  return new Response(blob.stream, {
    headers: { "content-type": blob.blob.contentType ?? "image/jpeg", "cache-control": "private, max-age=86400" },
  });
}
