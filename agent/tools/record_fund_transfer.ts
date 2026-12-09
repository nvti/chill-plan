import { defineTool } from "eve/tools";
import { always } from "eve/tools/approval";
import { z } from "zod";
import { recordWeekUnlock } from "../../src/lib/plan";
import { getTimeZone } from "../../src/lib/settings";
import { addDays, toLocalDate } from "../../src/scoring/dates";

export default defineTool({
  description:
    "After the Sunday meeting, record that the money unlocked by a finished week was moved into the 'Quỹ thưởng' savings pot. Idempotent per week. Defaults to the week that ends today/this Sunday.",
  inputSchema: z.object({
    week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Any local date in the week"),
  }),
  approval: { request: always(), prompt: () => "Bố mẹ chuyển tiền tuần này vào Quỹ thưởng rồi hả? Con ghi lại nha? 🐾" },
  async execute({ week }) {
    const day = week ?? toLocalDate(new Date(), await getTimeZone());
    const { entry, duplicate } = await recordWeekUnlock(day);
    return { duplicate, weekStart: entry.weekStart, points: entry.points, amountCents: entry.amountCents, nextWeek: addDays(entry.weekStart ?? day, 7) };
  },
});
