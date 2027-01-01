import { defineTool } from "eve/tools";
import { z } from "zod";
import { getProgress } from "../../src/lib/plan";
import { getTimeZone } from "../../src/lib/settings";
import { toLocalDate } from "../../src/scoring/dates";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export default defineTool({
  description:
    "Weekly scores derived from check-ins (never stored): per habit and person the check-in count, level reached (none/min/target/exempt), points, streaks, team bonus, sponsor points, and money unlocked. Monthly habits are in `monthly`: times done this month against the monthly target. Defaults to the current week.",
  inputSchema: z.object({
    from: day.optional().describe("Local date (YYYY-MM-DD) inside the first week"),
    to: day.optional().describe("Local date inside the last week"),
  }),
  async execute({ from, to }) {
    const today = toLocalDate(new Date(), await getTimeZone());
    return getProgress({ from: from ?? to ?? today, to: to ?? today });
  },
});
