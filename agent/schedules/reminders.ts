import { defineSchedule } from "eve/schedules";
import { callName, dueReminders, listPeople } from "../../src/lib/plan";
import { trialUserId, groupChatId } from "../../src/lib/config";
import { postAsDoDo } from "../lib/proactive";

const WINDOW_MIN = 15; // Hobby plan: at most once every 15 minutes.

/** Reminds in the group shortly before each scheduled slot. Đô Đô writes it fresh each time. */
export default defineSchedule({
  cron: "*/15 * * * *",
  async run({ to, waitUntil, appAuth }) {
    const chatId = groupChatId();
    // Trial mode posts nothing in the group.
    if (!chatId || trialUserId()) return;
    waitUntil(
      (async () => {
        // Anchor on the 15-minute boundary so scheduler jitter can't skip or repeat a slot.
        const now = new Date(Math.floor(Date.now() / (WINDOW_MIN * 60_000)) * WINDOW_MIN * 60_000);
        const [due, people] = await Promise.all([dueReminders(now, WINDOW_MIN), listPeople()]);
        if (due.length === 0) return;
        const name = new Map(people.map((p) => [p.id, callName(p)]));
        const items = due.map(({ slot, goal }) => {
          const who = slot.personId ? name.get(slot.personId) : goal.shared ? "Bố mẹ (mục tiêu chung)" : goal.ownerId ? name.get(goal.ownerId) : "Bố mẹ";
          return { who: who ?? "Bố mẹ", goal: goal.title, at: slot.at.slice(0, 5), place: slot.place, min: goal.minText };
        });
        const facts = items.map((i) => `- ${i.who}: ${i.goal} lúc ${i.at}${i.place ? `, ở ${i.place}` : ""}${i.min ? `; mức tối thiểu: ${i.min}` : ""}`);
        await postAsDoDo({
          to,
          chatId,
          auth: appAuth,
          key: `reminder:${now.toISOString()}`,
          kind: "nhắc lịch",
          brief: [
            "Write one short reminder in the group for these upcoming slots:",
            ...facts,
            "Say who, what and what time. Mention the minimum lightly as the easy option when there is one. Invite them to send a photo or a line to check in when done. If you know this week's progress or a streak from the conversation, you may mention it in a few words.",
          ].join("\n"),
          fallback: items
            .map((i) => `⏰ Meo~ ${i.who} ơi, ${i.at} là giờ ${i.goal}${i.place ? ` ở ${i.place}` : ""} rồi nè 🐾${i.min ? `\nBận quá thì mức tối thiểu thôi cũng được nha: ${i.min}` : ""}`)
            .concat("Xong thì gửi con tấm ảnh hoặc một dòng để check-in nha 😽")
            .join("\n"),
        });
      })(),
    );
  },
});
