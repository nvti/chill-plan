/**
 * Creates the two people. Usage:
 *   PERSON_1="Tên 1:123456789" PERSON_2="Tên 2:987654321" npm run db:seed
 * (name:telegram_user_id; the id is optional and can be added later).
 */
import "dotenv/config";
import { db, schema } from "../src/db";

const specs = [process.env.PERSON_1, process.env.PERSON_2].filter(Boolean) as string[];
if (specs.length !== 2) {
  console.error('Set PERSON_1 and PERSON_2 as "Name:telegramUserId".');
  process.exit(1);
}
const existing = await db().select().from(schema.people);
if (existing.length > 0) {
  console.log("People already exist:", existing.map((p) => `${p.id} ${p.name}`).join(", "));
  process.exit(0);
}
for (const spec of specs) {
  const [name, telegramUserId] = spec.split(":");
  const [row] = await db().insert(schema.people).values({ name: name.trim(), telegramUserId: telegramUserId?.trim() || null }).returning();
  console.log("Created", row.id, row.name);
}
