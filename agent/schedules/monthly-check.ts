import { defineSchedule } from "eve/schedules";
import { monthlyGaps } from "../../src/lib/plan";
import { trialUserId, groupChatId } from "../../src/lib/config";
import { isMonthlyCheckDay } from "../../src/lib/monthly";
import { getTimeZone } from "../../src/lib/settings";
import { inQuarterHourWindow, localClock, nearestQuarterHour } from "../../src/scoring/dates";
import { postAsDoDo } from "../lib/proactive";

/**
 * Monday of the month's third week, 19:00 household time: reminds about monthly
 * habits (workshop, event, cleaning) that are neither done nor in the calendar.
 * Silent when nothing is missing. Checks the local time itself, like the others.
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
        if (!isMonthlyCheckDay(clock.date) || !inQuarterHourWindow(clock.minuteOfDay, 19, 0)) return;
        const gaps = await monthlyGaps(clock.date);
        if (gaps.length === 0) return;
        const lines = gaps.map((g) => `• ${g.who}: ${g.goal}, đã làm ${g.done}/${g.target}, đã có trong lịch ${g.planned.length}, còn thiếu ${g.missing}`);
        await postAsDoDo({
          to,
          chatId,
          auth: appAuth,
          key: `monthly-check:${clock.date.slice(0, 7)}`,
          kind: "kiểm tra việc theo tháng",
          brief: [
            `Third week of month ${Number(clock.date.slice(5, 7))}. These monthly activities are neither done nor in the calendar yet:`,
            ...lines,
            "Write one short, light message: say what is still missing this month and invite them to pick a date and tell you, so you can put it in the calendar; if they already did it, one line to check in is enough. No guilt-tripping.",
          ].join("\n"),
          fallback: `🗓️ Meo~ Tuần thứ 3 của tháng rồi, mấy việc này chưa làm mà cũng chưa có trong lịch nè:\n${lines.join("\n")}\nBố mẹ chọn ngày rồi nhắn con để con thêm vào lịch nha. Làm rồi thì gửi con một dòng check-in 🐾`,
        });
      })(),
    );
  },
});
