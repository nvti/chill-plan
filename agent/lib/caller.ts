import { personByTelegramId } from "../../src/lib/plan";

type AuthLike = { attributes?: Readonly<Record<string, string | readonly string[]>> } | null | undefined;

/** The Telegram user id of the person who sent the current message, if any. */
export function telegramUserId(auth: AuthLike): string | undefined {
  const id = auth?.attributes?.user_id;
  return typeof id === "string" ? id : undefined;
}

/** The person who sent the current Telegram message. Tools always act for the sender. */
export async function resolvePersonId(auth: AuthLike): Promise<number> {
  const tg = telegramUserId(auth);
  if (!tg) throw new Error("This action only works from Telegram, for the person who sent the message.");
  const p = await personByTelegramId(tg);
  if (!p) throw new Error(`Telegram user ${tg} is not linked to a person. Run: pnpm plan person:link <personId> ${tg}`);
  return p.id;
}

/** True when the current message came from a one-to-one chat with the bot (or a nudge started there). */
export function isPrivateChat(auth: AuthLike): boolean {
  return auth?.attributes?.chat_type === "private";
}
