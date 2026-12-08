import { posix } from "node:path";
import { defineTool } from "eve/tools";
import { z } from "zod";
import { resolvePersonId } from "../lib/caller";
import { activeGoalsFor, recordCheckIn } from "../../src/lib/plan";
import { storeCheckInPhoto } from "../../src/lib/photos";

const ATTACHMENTS_DIR = "/workspace/.eve/attachments/";
const IMAGE_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic" };

export default defineTool({
  description: `Record a check-in for one goal after the person confirmed the goal and level (use ask_question first).
Pass photoPath = the path from the message's "Attached file" label when there is a photo; it is copied to private storage.`,
  inputSchema: z.object({
    goalId: z.number().int(),
    level: z.enum(["min", "target"]).describe("min = reached the minimum level, target = reached the target level"),
    note: z.string().max(2000).optional().describe("The caption, as written"),
    photoPath: z.string().optional(),
    doneAt: z.string().datetime({ offset: true }).optional().describe("When it was done, if not now (e.g. 'yesterday')"),
    personId: z.number().int().optional().describe("Only over MCP; on Telegram it is the sender"),
  }),
  async execute(input, ctx) {
    const personId = await resolvePersonId(ctx.session.auth.current, input.personId);
    const mine = await activeGoalsFor(personId);
    if (!mine.some((g) => g.id === input.goalId)) {
      throw new Error(`Goal ${input.goalId} is not an active goal of this person. Active: ${mine.map((g) => `${g.id} ${g.title}`).join("; ")}`);
    }
    const doneAt = input.doneAt ? new Date(input.doneAt) : new Date();

    let photoPath: string | null = null;
    if (input.photoPath) {
      const file = posix.normalize(input.photoPath);
      if (!file.startsWith(ATTACHMENTS_DIR)) throw new Error(`photoPath must be under ${ATTACHMENTS_DIR}.`);
      const ext = (posix.extname(file).slice(1) || "jpg").toLowerCase();
      const sandbox = await ctx.getSandbox();
      const bytes = await sandbox.readBinaryFile({ path: file, signal: ctx.abortSignal });
      if (!bytes) throw new Error("The photo is no longer available; ask them to send it again or record without it.");
      photoPath = await storeCheckInPhoto({ bytes, personId, goalId: input.goalId, at: doneAt, extension: ext, contentType: IMAGE_TYPES[ext] ?? "application/octet-stream" });
    }

    const chatId = ctx.session.auth.current?.attributes?.chat_id;
    const messageId = ctx.session.auth.current?.attributes?.message_id;
    const { checkIn, duplicate } = await recordCheckIn({
      goalId: input.goalId,
      personId,
      level: input.level,
      note: input.note ?? null,
      photoPath,
      doneAt,
      source: typeof messageId === "string" ? { chatId: typeof chatId === "string" ? chatId : undefined, messageId } : undefined,
    });
    return { id: checkIn.id, duplicate, goalId: checkIn.goalId, level: checkIn.level, hasPhoto: Boolean(checkIn.photoPath), doneAt: checkIn.doneAt.toISOString() };
  },
});
