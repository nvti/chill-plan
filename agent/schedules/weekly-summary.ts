import { defineSchedule } from "eve/schedules";
import { getFund, getProgress } from "../../src/lib/plan";
import { trialUserId, groupChatId } from "../../src/lib/config";
import { getTimeZone } from "../../src/lib/settings";
import { formatWeeklySummary } from "../../src/lib/summary";
import { inQuarterHourWindow, localClock, nearestQuarterHour } from "../../src/scoring/dates";
import { postAsDoDo } from "../lib/proactive";

/**
 * Sunday 19:00 household time: week summary, points and money unlocked, to open
 * the weekly meeting. Runs every 15 minutes in UTC and checks the local time
 * itself, because the time zone is a setting that can change at runtime.
 */
export default defineSchedule({
  cron: "*/15 * * * *",
  async run({ to, waitUntil, appAuth }) {
    const chatId = groupChatId();
    // Trial mode posts nothing in the group.
    if (!chatId || trialUserId()) return;
    waitUntil(
      (async () => {
        const clock = localClock(nearestQuarterHour(new Date()), await getTimeZone());
        if (clock.weekday !== 7 || !inQuarterHourWindow(clock.minuteOfDay, 19, 0)) return;
        const today = clock.date;
        const [weeks, fund] = await Promise.all([getProgress({ from: `${today.slice(0, 7)}-01`, to: today }), getFund()]);
        const week = weeks.at(-1);
        if (!week) return;
        const summary = formatWeeklySummary(week, fund.balanceCents);
        await postAsDoDo({
          to,
          chatId,
          auth: appAuth,
          key: `weekly-summary:${week.weekStart}`,
          kind: "tổng kết tuần",
          brief: [
            "Write the Sunday summary that opens the weekly meeting, from the computed data below. Keep every number, level and amount exactly as given (never recompute). Per person: each habit's count and level and points, then team bonus, points jar, money unlocked, fund balance.",
            "Add your own touch: one or two specific cheers for what went well, and one kind line about what was hard (comeback rules: the minimum counts, never skip twice in a row). Close by inviting them to the ~20' meeting (results, what got in the way, next week's slots, move the money) and to type /chuyenquy after the transfer.",
            "",
            summary,
          ].join("\n"),
          fallback: summary,
        });
      })(),
    );
  },
});
