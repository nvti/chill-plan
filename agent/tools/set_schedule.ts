import { defineTool } from "eve/tools";
import { z } from "zod";
import { setSchedule } from "../../src/lib/plan";

export default defineTool({
  description:
    "Replace a goal's weekly slots (when and where), e.g. Tue and Thu 06:30 plus Sun 08:00. The bot reminds before each slot. Pass an empty list to clear.",
  inputSchema: z.object({
    goalId: z.number().int(),
    slots: z.array(
      z.object({
        weekday: z.number().int().min(1).max(7).describe("1 = Monday … 7 = Sunday"),
        at: z.string().regex(/^\d{2}:\d{2}$/).describe("Local time HH:MM"),
        place: z.string().nullable().optional(),
        personId: z.number().int().nullable().optional().describe("For a shared goal, whose slot this is; omit for both"),
        remindBeforeMin: z.number().int().min(0).max(720).optional(),
      }),
    ),
  }),
  async execute({ goalId, slots }) {
    return setSchedule(goalId, slots);
  },
});
