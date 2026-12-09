import { defineTool } from "eve/tools";
import { z } from "zod";
import { isPrivateChat, resolvePersonId } from "../lib/caller";
import { callName, personByTelegramId } from "../../src/lib/plan";
import { telegramUserId } from "../lib/caller";
import { daysUntil, getPrepConfig, PREP_TOPIC_LABELS, PREP_TOPICS, prepNotesFor } from "../../src/lib/prep";
import { getTimeZone } from "../../src/lib/settings";
import { toLocalDate } from "../../src/scoring/dates";

export default defineTool({
  description:
    "Planning preparation (private chat only): the meeting date, days left, and the sender's OWN prep notes per topic (never the partner's), so you can pick up where the conversation left off. Load the planning-prep skill before coaching.",
  inputSchema: z.object({}),
  async execute(_input, ctx) {
    const auth = ctx.session.auth.current;
    if (!isPrivateChat(auth)) throw new Error("Prep notes are private: use them only in a one-to-one chat with Đô Đô.");
    const personId = await resolvePersonId(auth);
    const cfg = await getPrepConfig();
    const notes = await prepNotesFor(personId, cfg.year);
    const me = await personByTelegramId(telegramUserId(auth)!);
    return {
      /** How to address the person: "Bố" or "Mẹ"; you are "con". */
      you: me ? callName(me) : null,
      ...cfg,
      daysLeft: daysUntil(toLocalDate(new Date(), await getTimeZone()), cfg.meetingDate),
      topics: PREP_TOPICS.map((topic) => {
        const n = notes.find((x) => x.topic === topic);
        return { topic, label: PREP_TOPIC_LABELS[topic], status: n ? (n.done ? "done" : "in_progress") : "not_started", content: n?.content ?? null };
      }),
    };
  },
});
