import { defineDynamic, defineInstructions } from "eve/instructions";
import { callName, personByTelegramId } from "../../src/lib/plan";
import { telegramUserId } from "../lib/caller";

/**
 * Tells Đô Đô, on every model call, who is talking right now and how to address
 * them. In a private chat the model only sees a numeric Telegram id, which it
 * doesn't reliably match to bố/mẹ on its own.
 */
export default defineDynamic(async (ctx) => {
  const tg = telegramUserId(ctx.session.auth.current);
  if (!tg) {
    return defineInstructions({
      content:
        "# Who you are talking to\n\nThis turn was started by a schedule, not by one person. Address the couple together as \"bố mẹ\" and call yourself \"con\". Never use anh, chị, bạn, mình, em or cậu.",
    });
  }
  // Memo results must be plain JSON, so keep only the name (a person row has Dates).
  const name = await ctx.memo(["sender", tg], async () => {
    const person = await personByTelegramId(tg);
    return person ? callName(person) : null;
  });
  if (!name) return null;
  const lower = name.toLowerCase();
  return defineInstructions({
    content: `# Who you are talking to

The current message comes from **${name}** (Telegram user ${tg}). Call them "${lower}" (e.g. "${name} ơi", "${lower} kể con nghe…") and call yourself "con". Never use anh, chị, bạn, mình, em or cậu, for them or for yourself.`,
  });
});
