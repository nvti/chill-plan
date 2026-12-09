import { defineSchedule } from "eve/schedules";
import { callName, dueReminders, listPeople } from "../../src/lib/plan";
import { groupChatId } from "../../src/lib/config";
import { sendTelegramMessage } from "../../src/lib/telegram";

const WINDOW_MIN = 15; // Hobby plan: at most once every 15 minutes.

/** Reminds in the group shortly before each scheduled slot. No model call. */
export default defineSchedule({
  cron: "*/15 * * * *",
  async run({ waitUntil }) {
    const chatId = groupChatId();
    if (!chatId) return;
    waitUntil(
      (async () => {
        // Anchor on the 15-minute boundary so scheduler jitter can't skip or repeat a slot.
        const now = new Date(Math.floor(Date.now() / (WINDOW_MIN * 60_000)) * WINDOW_MIN * 60_000);
        const [due, people] = await Promise.all([dueReminders(now, WINDOW_MIN), listPeople()]);
        const name = new Map(people.map((p) => [p.id, callName(p)]));
        for (const { slot, goal } of due) {
          const who = slot.personId ? name.get(slot.personId) : goal.shared ? "Bố mẹ" : goal.ownerId ? name.get(goal.ownerId) : "Bố mẹ";
          const where = slot.place ? ` ở ${slot.place}` : "";
          const min = goal.minText ? `\nBận quá thì mức tối thiểu thôi cũng được nha: ${goal.minText}` : "";
          await sendTelegramMessage(
            chatId,
            `⏰ Meo~ ${who} ơi, ${slot.at.slice(0, 5)} là giờ ${goal.title}${where} rồi nè 🐾${min}\nXong thì gửi con tấm ảnh hoặc một dòng để check-in nha 😽`,
          );
        }
      })(),
    );
  },
});
