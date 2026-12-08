import { personByTelegramId } from "../../src/lib/plan";

type AuthLike = { attributes?: Readonly<Record<string, string | readonly string[]>> } | null | undefined;

/** The Telegram user id of the person who sent the current message, if any. */
export function telegramUserId(auth: AuthLike): string | undefined {
  const id = auth?.attributes?.user_id;
  return typeof id === "string" ? id : undefined;
}

/**
 * Resolves who is acting. On Telegram it is the sender; over MCP the caller
 * must say who (`personId`), because the planning chat is shared.
 */
export async function resolvePersonId(auth: AuthLike, explicit?: number): Promise<number> {
  const tg = telegramUserId(auth);
  if (tg) {
    const p = await personByTelegramId(tg);
    if (!p) throw new Error(`Telegram user ${tg} is not linked to a person. Add their telegram_user_id in the people table.`);
    if (explicit !== undefined && explicit !== p.id) throw new Error("You can only act for yourself on Telegram.");
    return p.id;
  }
  if (explicit === undefined) throw new Error("Pass personId (see list_people) to say who this is for.");
  return explicit;
}
