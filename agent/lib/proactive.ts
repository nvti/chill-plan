import type { ScheduleHandlerArgs } from "eve/schedules";
import telegram from "../channels/telegram";
import { sendTelegramMessage } from "../../src/lib/telegram";

/** Marks a turn the schedules started; agent/instructions.md tells Đô Đô how to handle it. */
export const AUTO_PREFIX = "[Lời nhắc tự động";

type Auth = ScheduleHandlerArgs["appAuth"];

/**
 * Has Đô Đô write a scheduled message itself (one model turn in that chat), so
 * the wording changes every time and can build on the conversation. `brief`
 * says what the message is for and every fact it must carry. If the turn can't
 * be started, `fallback` is sent as fixed text so the message isn't lost.
 */
export async function postAsDoDo(opts: {
  to: ScheduleHandlerArgs["to"];
  chatId: string;
  auth: Auth;
  /** Unique per message, so a retried cron run doesn't post twice. */
  key: string;
  kind: string;
  brief: string;
  fallback: string;
}): Promise<void> {
  try {
    await opts.to(telegram, { chatId: opts.chatId }).send(`${AUTO_PREFIX}: ${opts.kind}]\n${opts.brief}`, {
      auth: opts.auth,
      idempotencyKey: opts.key,
    });
  } catch (error) {
    console.error(`Đô Đô could not write the ${opts.kind} message; sending the fixed text`, error);
    await sendTelegramMessage(opts.chatId, opts.fallback);
  }
}
