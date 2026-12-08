import { defineTool } from "eve/tools";
import { z } from "zod";
import { upsertGoal } from "../../src/lib/plan";

export default defineTool({
  description: `Create a goal, or update one when id is given. Rules from the couple's method:
- Each person: 2 own goals + 1 goal gifted by the partner (set sponsorId = the partner, who accompanies it) + 1–2 shared goals (shared = true, no owner).
- Habit: set minPerWeek/targetPerWeek (check-ins per week) and the human-readable minText/targetText; the minimum must be doable in the worst week.
- Project: has an end; split into monthly milestones; 1–2 projects per quarter.
- A gifted goal is a gift, never a fix; the receiver sets its min/target levels.`,
  inputSchema: z.object({
    id: z.number().int().optional(),
    year: z.number().int(),
    quarter: z.number().int().min(1).max(4).nullable().optional(),
    type: z.enum(["habit", "project"]),
    title: z.string().min(1),
    direction: z.string().nullable().optional().describe("One-sentence direction for the year"),
    ownerId: z.number().int().nullable().optional(),
    sponsorId: z.number().int().nullable().optional(),
    shared: z.boolean().optional(),
    minText: z.string().nullable().optional(),
    targetText: z.string().nullable().optional(),
    minPerWeek: z.number().int().min(0).max(21).nullable().optional(),
    targetPerWeek: z.number().int().min(0).max(21).nullable().optional(),
    keywords: z.array(z.string()).optional().describe("Words that identify the goal in a check-in caption, e.g. ['chạy', 'run']"),
    status: z.enum(["active", "paused", "done", "dropped"]).optional(),
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  }),
  async execute(input) {
    const g = await upsertGoal(input);
    return { ...g, createdAt: g.createdAt.toISOString(), updatedAt: g.updatedAt.toISOString() };
  },
});
