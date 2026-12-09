import { defineSchedule } from "eve/schedules";
import telegram from "../channels/telegram";
import { groupChatId, timeZone } from "../../src/lib/config";
import {
  daysUntil,
  formatAnnouncement,
  formatGroupStatus,
  formatMeetingDay,
  getPrepConfig,
  markAnnounced,
  needsNudge,
  prepActions,
  prepProgress,
  wasAnnounced,
} from "../../src/lib/prep";
import { canMessage, sendTelegramMessage } from "../../src/lib/telegram";
import { toLocalDate } from "../../src/scoring/dates";

/**
 * Preparation for the yearly planning meeting (see src/lib/prep.ts):
 * - once: an announcement in the group with the link to each private chat;
 * - a few evenings: a private nudge from Đô Đô (a model turn in that person's
 *   chat, so it continues the conversation where it stopped);
 * - a few evenings: progress in the group (topics only, never content);
 * - the meeting day: an agenda in the group.
 * Fixed days only, at most one message per person per evening: no spam.
 */
export default defineSchedule({
  cron: "0 * * * *",
  timezone: process.env.APP_TIMEZONE || "Europe/Berlin",
  async run({ to, waitUntil }) {
    const chatId = groupChatId();
    waitUntil(
      (async () => {
        const now = new Date();
        const tz = timeZone();
        const cfg = await getPrepConfig();
        const daysLeft = daysUntil(toLocalDate(now, tz), cfg.meetingDate);
        if (daysLeft < 0) return;
        const localHour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz }).format(now));
        const actions = prepActions({ daysLeft, localHour, announced: await wasAnnounced(cfg.year) });
        if (actions.length === 0) return;
        const bot = process.env.TELEGRAM_BOT_USERNAME;
        const progress = await prepProgress(cfg.year);

        if (actions.includes("announce") && chatId) {
          await sendTelegramMessage(chatId, formatAnnouncement(cfg, bot));
          await markAnnounced(cfg.year);
        }
        if (actions.includes("group_status") && chatId) await sendTelegramMessage(chatId, formatGroupStatus(cfg, daysLeft, progress, bot));
        if (actions.includes("meeting_day") && chatId) await sendTelegramMessage(chatId, formatMeetingDay(cfg, progress));

        if (actions.includes("dm_nudge")) {
          for (const p of progress) {
            const tg = p.telegramUserId;
            if (!tg || !needsNudge(p, now) || !(await canMessage(tg))) continue;
            const status = p.done.length === 0 && p.started.length === 0 ? "chưa bắt đầu trò chuyện chuẩn bị" : "đang chuẩn bị dở";
            await to(telegram, { chatId: tg }).send(
              `[Lời nhắc tự động từ lịch chuẩn bị, không phải người này nhắn] Còn ${daysLeft} ngày đến buổi lập kế hoạch ${cfg.year} (${cfg.meetingLabel}); người này ${status}. ` +
                "Hãy gọi get_prep_notes rồi nhắn MỘT tin ngắn, ấm áp để mời họ quay lại: nếu đã bắt đầu thì nhắc nhẹ chuyện đang nói dở và hỏi đúng một câu hỏi cụ thể tiếp theo; nếu chưa thì mời bắt đầu bằng một câu hỏi thật dễ trả lời. Không liệt kê phần còn thiếu, không tạo áp lực.",
              {
                // Acts as that person in their own private chat, so the prep tools see their notes only.
                auth: {
                  authenticator: "planning-prep-schedule",
                  issuer: "telegram",
                  principalId: `telegram:${tg}`,
                  principalType: "user",
                  attributes: { chat_id: tg, chat_type: "private", user_id: tg },
                },
                idempotencyKey: `prep-nudge:${cfg.year}:${daysLeft}:${tg}`,
              },
            );
          }
        }
      })(),
    );
  },
});
