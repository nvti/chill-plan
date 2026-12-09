import { defineSchedule } from "eve/schedules";
import { callName, peopleWithoutCheckInToday } from "../../src/lib/plan";
import { trialUserId, groupChatId } from "../../src/lib/config";
import { getTimeZone } from "../../src/lib/settings";
import { inQuarterHourWindow, localClock, nearestQuarterHour } from "../../src/scoring/dates";
import { postAsDoDo } from "../lib/proactive";

/**
 * One gentle evening nudge at 20:30 household time for planned slots with no
 * check-in today. Never more. Runs every 15 minutes in UTC and checks the local
 * time itself, because the time zone is a setting that can change at runtime.
 */
export default defineSchedule({
  cron: "*/15 * * * *",
  async run({ to, waitUntil, appAuth }) {
    const chatId = groupChatId();
    // Trial mode posts nothing in the group.
    if (!chatId || trialUserId()) return;
    waitUntil(
      (async () => {
        const now = new Date();
        const clock = localClock(nearestQuarterHour(now), await getTimeZone());
        if (!inQuarterHourWindow(clock.minuteOfDay, 20, 30)) return;
        const missing = await peopleWithoutCheckInToday(now);
        if (missing.length === 0) return;
        const lines = missing.map((m) => `• ${callName(m.person)}: ${m.missing.join(", ")}`);
        await postAsDoDo({
          to,
          chatId,
          auth: appAuth,
          key: `evening-nudge:${clock.date}`,
          kind: "nhắc tối",
          brief: [
            "Evening check: these planned activities have no check-in yet today:",
            ...lines,
            "Write one gentle message: maybe they did it and forgot to check in (one line is enough), and if not, the minimum still counts tonight. Warm, never guilt-tripping. This is the only nudge today.",
          ].join("\n"),
          fallback: `🌙 Meo~ Tối rồi, con điểm danh nhẹ xíu nè:\n${lines.join("\n")}\nLàm rồi thì nhắn con một dòng là được. Chưa làm thì mức tối thiểu vẫn còn kịp đó, con tin bố mẹ 💪🐾`,
        });
      })(),
    );
  },
});
