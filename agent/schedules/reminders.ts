import { defineSchedule } from "eve/schedules";
import { dueReminders, listPeople } from "../../src/lib/plan";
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
        const name = new Map(people.map((p) => [p.id, p.name]));
        for (const { slot, goal } of due) {
          const who = slot.personId ? name.get(slot.personId) : goal.shared ? "Cả hai" : goal.ownerId ? name.get(goal.ownerId) : "";
          const where = slot.place ? ` @ ${slot.place}` : "";
          const min = goal.minText ? `\nTối thiểu: ${goal.minText}` : "";
          await sendTelegramMessage(chatId, `⏰ ${who}: ${goal.title} lúc ${slot.at.slice(0, 5)}${where}.${min}\nXong thì gửi ảnh/caption để check-in nhé.`);
        }
      })(),
    );
  },
});
