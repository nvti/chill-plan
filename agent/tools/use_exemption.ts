import { defineTool } from "eve/tools";
import { z } from "zod";
import { resolvePersonId } from "../lib/caller";
import { useExemption } from "../../src/lib/plan";
import { getTimeZone } from "../../src/lib/settings";
import { toLocalDate } from "../../src/scoring/dates";

export default defineTool({
  description:
    "Use the monthly skip card (thẻ miễn: sick, business trip) for a week, so that week doesn't count as a failure. One per person per month. Defaults to the current week.",
  inputSchema: z.object({
    week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Any local date in the week"),
    reason: z.string().optional(),
  }),
  async execute({ week, reason }, ctx) {
    const pid = await resolvePersonId(ctx.session.auth.current);
    return useExemption(pid, week ?? toLocalDate(new Date(), await getTimeZone()), reason);
  },
});
