import { defineSchedule } from "eve/schedules";
import { getFund, getProgress } from "../../src/lib/plan";
import { groupChatId, timeZone } from "../../src/lib/config";
import { sendTelegramMessage } from "../../src/lib/telegram";
import { formatWeeklySummary } from "../../src/lib/summary";
import { toLocalDate } from "../../src/scoring/dates";

/** Sunday evening: week summary, points and money unlocked, to open the weekly meeting. */
export default defineSchedule({
  cron: "0 19 * * 0",
  timezone: process.env.APP_TIMEZONE || "Europe/Berlin",
  async run({ waitUntil }) {
    const chatId = groupChatId();
    if (!chatId) return;
    waitUntil(
      (async () => {
        const today = toLocalDate(new Date(), timeZone());
        const [weeks, fund] = await Promise.all([getProgress({ from: `${today.slice(0, 7)}-01`, to: today }), getFund()]);
        const week = weeks.at(-1);
        if (!week) return;
        await sendTelegramMessage(chatId, formatWeeklySummary(week, fund.balanceCents));
      })(),
    );
  },
});
