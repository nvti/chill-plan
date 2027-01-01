import { defineTool } from "eve/tools";
import { z } from "zod";
import { addDate, removeDate } from "../../src/lib/plan";

export default defineTool({
  description:
    "Put a one-off date for a goal in the calendar, or take it out, e.g. the art workshop on 2027-01-30 at 10:00. For monthly habits and single sessions; weekly slots use set_schedule. The bot reminds before it. To move a date, remove the old one and add the new one.",
  inputSchema: z.object({
    action: z.enum(["add", "remove"]),
    goalId: z.number().int(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Local date YYYY-MM-DD"),
    at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().describe("Local time HH:MM; 09:00 when they gave no time"),
    place: z.string().max(200).optional(),
  }),
  async execute({ action, goalId, date, at, place }) {
    return action === "add" ? addDate({ goalId, date, at, place }) : removeDate(goalId, date);
  },
});
