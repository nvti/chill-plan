import { defineTool } from "eve/tools";
import { z } from "zod";
import { resolvePersonId, telegramUserId } from "../lib/caller";
import { loginUrl } from "../../src/lib/web-auth";
import { sendTelegramMessage } from "../../src/lib/telegram";

export default defineTool({
  description:
    "Sign-in link for the web app (/web). Sends the sender a one-time link (valid 15 minutes) in a private chat. If the bot cannot message them privately (they never started it), returns the link instead so you can post it.",
  inputSchema: z.object({}),
  async execute(_input, ctx) {
    const auth = ctx.session.auth.current;
    const personId = await resolvePersonId(auth);
    const url = loginUrl(personId);
    try {
      await sendTelegramMessage(telegramUserId(auth)!, `Meo~ Link vào chill-plan nè 🐾 Chỉ dùng được một lần, sau 15 phút là hết hạn nha:\n${url}`);
      return { sentPrivately: true };
    } catch {
      return { sentPrivately: false, url };
    }
  },
});
