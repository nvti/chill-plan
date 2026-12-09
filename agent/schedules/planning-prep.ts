import { defineSchedule } from "eve/schedules";
import { postAsDoDo } from "../lib/proactive";
import { groupChatId, trialUserId } from "../../src/lib/config";
import { getTimeZone } from "../../src/lib/settings";
import {
  daysUntil,
  formatAnnouncement,
  formatGroupStatus,
  formatMeetingDay,
  getPrepConfig,
  markAnnounced,
  needsNudge,
  prepActions,
  PREP_TOPICS,
  prepProgress,
  startLink,
  wasAnnounced,
} from "../../src/lib/prep";
import { canMessage } from "../../src/lib/telegram";
import { toLocalDate } from "../../src/scoring/dates";

/**
 * Preparation for the yearly planning meeting (see src/lib/prep.ts):
 * Every message is written by Đô Đô each time (agent/lib/proactive.ts), with
 * the fixed text in src/lib/prep.ts as a fallback.
 * - once: an announcement in the group with the link to each private chat;
 * - a few evenings: a private nudge from Đô Đô (a model turn in that person's
 *   chat, so it continues the conversation where it stopped);
 * - a few evenings: progress in the group (topics only, never content);
 * - the meeting day: an agenda in the group.
 * Fixed days only, at most one message per person per evening: no spam.
 */
export default defineSchedule({
  // Hourly in UTC; the local hour is computed from the time zone setting.
  cron: "0 * * * *",
  async run({ to, waitUntil, appAuth }) {
    // Trial mode: nothing in the group (the announcement waits until the trial ends);
    // private nudges only to the trial user.
    const trial = trialUserId();
    const chatId = trial ? undefined : groupChatId();
    waitUntil(
      (async () => {
        const now = new Date();
        const tz = await getTimeZone();
        const cfg = await getPrepConfig();
        const daysLeft = daysUntil(toLocalDate(now, tz), cfg.meetingDate);
        if (daysLeft < 0) return;
        const localHour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz }).format(now));
        const actions = prepActions({ daysLeft, localHour, announced: await wasAnnounced(cfg.year) });
        if (actions.length === 0) return;
        const bot = process.env.TELEGRAM_BOT_USERNAME;
        const progress = await prepProgress(cfg.year);

        const link = startLink(bot);
        const group = (kind: string, key: string, brief: string, fallback: string) =>
          chatId ? postAsDoDo({ to, chatId, auth: appAuth, key: `${key}:${cfg.year}`, kind, brief, fallback }) : Promise.resolve();

        if (actions.includes("announce") && chatId) {
          await group(
            "thông báo chuẩn bị kế hoạch",
            "prep-announce",
            [
              `Announce in the group that the planning meeting for ${cfg.year} is ${cfg.meetingLabel} (${daysLeft} days from now), and invite each of them to prepare privately with you first. Cover, in your own words:`,
              "- it's a relaxed chat, not a form: you ask one small question at a time (e.g. which photo this year made them smile) and the ideas come little by little;",
              "- by the meeting each brings: 2 things they want for themselves, 1 goal to gift the other (a secret until the meeting), a few ideas for 2 shared goals, a few wishlist rewards;",
              `- where to start, their private chat with you: ${link} (copy this link exactly);`,
              "- 10–15 minutes a sitting over a few evenings is enough, and what they tell you privately stays between them and you.",
            ].join("\n"),
            formatAnnouncement(cfg, bot),
          );
          await markAnnounced(cfg.year);
        }
        if (actions.includes("group_status")) {
          const lines = progress.map((p) => {
            const n = p.done.length;
            return `- ${p.name}: ${n === 0 && p.started.length === 0 ? "not started" : `${n}/${PREP_TOPICS.length} parts done`}`;
          });
          await group(
            "tiến độ chuẩn bị",
            `prep-status:${daysLeft}`,
            [
              `${daysLeft} days until the planning meeting (${cfg.meetingLabel}). Post a light progress note in the group with exactly these counts (never any content of their private chats):`,
              ...lines,
              `Cheer what's done, no comparison between them, no pressure; remind them a little each evening is enough, and give the private-chat link ${link} (copy exactly).`,
            ].join("\n"),
            formatGroupStatus(cfg, daysLeft, progress, bot),
          );
        }
        if (actions.includes("meeting_day")) {
          const ready = progress.every((p) => p.done.length >= PREP_TOPICS.length);
          await group(
            "ngày họp kế hoạch",
            "prep-meeting-day",
            [
              `Tonight (${cfg.meetingLabel}) is the planning meeting for ${cfg.year}. Post an excited, warm message with a simple agenda:`,
              "1. each shares their 2 own goals; 2. open the gifts: they gift each other a goal (the receiver sets its minimum and target); 3. pick 2 shared goals from both sides' ideas; 4. settle weekly slots, the monthly reward budget and the wishlist.",
              ready ? "Both finished preparing: praise them, and say they can open Claude with their prep notes to start." : "Not everything was prepared, and that's fine: they can think it through together tonight. Don't say who did less.",
            ].join("\n"),
            formatMeetingDay(cfg, progress),
          );
        }

        if (actions.includes("dm_nudge")) {
          for (const p of progress) {
            const tg = p.telegramUserId;
            if (!tg || (trial && tg !== trial) || !needsNudge(p, now) || !(await canMessage(tg))) continue;
            const status = p.done.length === 0 && p.started.length === 0 ? "has not started preparing yet" : "is partway through preparing";
            await postAsDoDo({
              to,
              chatId: tg,
              // Acts as that person in their own private chat, so the prep tools see their notes only.
              auth: {
                authenticator: "planning-prep-schedule",
                issuer: "telegram",
                principalId: `telegram:${tg}`,
                principalType: "user",
                attributes: { chat_id: tg, chat_type: "private", user_id: tg },
              },
              key: `prep-nudge:${cfg.year}:${daysLeft}:${tg}`,
              kind: "rủ chuẩn bị kế hoạch",
              brief:
                `${daysLeft} days until the planning meeting for ${cfg.year} (${cfg.meetingLabel}); ${p.name} ${status}. ` +
                "Call get_prep_notes, then send ONE short, warm message inviting them back: if they started, recall lightly where you left off and ask exactly one concrete next question; if not, invite them with one very easy question. Don't list what's missing, no pressure.",
              fallback: `Meo~ ${p.name} ơi, con nhớ ${p.name.toLowerCase()} rồi 😽 Tối nay mình nói chuyện chuẩn bị kế hoạch một xíu nha? Còn ${daysLeft} ngày nữa là đến ${cfg.meetingLabel} đó 🐾`,
            });
          }
        }
      })(),
    );
  },
});
