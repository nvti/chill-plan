import { defineSchedule } from "eve/schedules";
import { callName, peopleWithoutCheckInToday } from "../../src/lib/plan";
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
        const lines = missing.map((m) => `• ${callName(m.person)}: ${m.missing.join(", ")}`);
        await sendTelegramMessage(
          chatId,
          `🌙 Meo~ Tối rồi, con điểm danh nhẹ xíu nè:\n${lines.join("\n")}\nLàm rồi thì nhắn con một dòng là được. Chưa làm thì mức tối thiểu vẫn còn kịp đó, con tin bố mẹ 💪🐾`,
        );
      })(),
    );
  },
});
