import { defineTool } from "eve/tools";
import { z } from "zod";
import { isPrivateChat, resolvePersonId } from "../lib/caller";
import { getPrepConfig, PREP_TOPICS, savePrepNote } from "../../src/lib/prep";

export default defineTool({
  description:
    "Planning preparation (private chat only): save or replace the sender's note for one topic. Write the FULL current summary for that topic each time (it overwrites), in Vietnamese, keeping the person's own words. Set done only after they confirmed the summary.",
  inputSchema: z.object({
    topic: z
      .enum(PREP_TOPICS)
      .describe("look_back, energy, own_1, own_2, gift (goal idea for the partner: secret), shared (ideas for the 2 shared goals), rewards (wishlist, budget)"),
    content: z.string().min(1).max(4000).describe("Short structured summary, e.g. for own_1: hướng 1 câu, loại, tối thiểu, mục tiêu, khi nào/ở đâu, vì sao quan trọng, trở ngại & cách xử lý"),
    done: z.boolean().optional().describe("True when the person agreed this topic is ready for the meeting"),
  }),
  async execute({ topic, content, done }, ctx) {
    const auth = ctx.session.auth.current;
    if (!isPrivateChat(auth)) throw new Error("Prep notes are private: save them only in a one-to-one chat with Đô Đô.");
    const personId = await resolvePersonId(auth);
    const { year } = await getPrepConfig();
    const row = await savePrepNote({ personId, year, topic, content, done });
    return { topic: row.topic, done: row.done, saved: true };
  },
});
