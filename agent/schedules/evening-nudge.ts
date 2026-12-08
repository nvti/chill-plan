import { defineSchedule } from "eve/schedules";
import { peopleWithoutCheckInToday } from "../../src/lib/plan";
import { groupChatId } from "../../src/lib/config";
import { sendTelegramMessage } from "../../src/lib/telegram";

/** One gentle evening nudge for planned slots with no check-in today. Never more. */
export default defineSchedule({
  cron: "30 20 * * *",
  timezone: process.env.APP_TIMEZONE || "Europe/Berlin",
  async run({ waitUntil }) {
    const chatId = groupChatId();
    if (!chatId) return;
    waitUntil(
      (async () => {
        const missing = await peopleWithoutCheckInToday(new Date());
        if (missing.length === 0) return;
        const lines = missing.map((m) => `• ${m.person.name}: ${m.missing.join(", ")}`);
        await sendTelegramMessage(
          chatId,
          `🌙 Hôm nay còn chưa check-in:\n${lines.join("\n")}\nNếu đã làm thì gửi caption là được. Nếu chưa, mức tối thiểu vẫn kịp đó 💪`,
        );
      })(),
    );
  },
});
