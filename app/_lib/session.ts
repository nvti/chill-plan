import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, schema } from "../../src/db";
import { SESSION_COOKIE, sessionPersonId } from "../../src/lib/web-auth";

/** The signed-in person, or null. Cached per request: the layout and the page both ask. */
export const currentPerson = cache(async () => {
  const id = sessionPersonId((await cookies()).get(SESSION_COOKIE)?.value);
  if (!id) return null;
  const [p] = await db().select().from(schema.people).where(eq(schema.people.id, id));
  return p ?? null;
});

/** The signed-in person; sends everyone else to /login. */
export async function requirePerson() {
  const p = await currentPerson();
  if (!p) redirect("/login");
  return p;
}
