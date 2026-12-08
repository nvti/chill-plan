import { defineTool } from "eve/tools";
import { z } from "zod";
import { getPlan } from "../../src/lib/plan";

export default defineTool({
  description:
    "Get the plan for a year: every goal (habit or project; own, gifted or shared) with its min/target levels, weekly schedule slots and project milestones.",
  inputSchema: z.object({
    year: z.number().int().min(2026).max(2100).describe("e.g. 2027"),
    quarter: z.number().int().min(1).max(4).optional().describe("Only goals for this quarter plus whole-year goals"),
  }),
  async execute({ year, quarter }) {
    const goals = await getPlan({ year, quarter });
    return goals.map((g) => ({
      ...g,
      createdAt: g.createdAt.toISOString(),
      updatedAt: g.updatedAt.toISOString(),
      milestones: g.milestones.map((m) => ({ ...m, doneAt: m.doneAt?.toISOString() ?? null })),
    }));
  },
});
