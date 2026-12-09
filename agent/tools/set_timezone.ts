import { defineTool } from "eve/tools";
import { z } from "zod";
import { getTimeZone, setTimeZone } from "../../src/lib/settings";

export default defineTool({
  description:
    "Read or change the household time zone. Weeks, check-in days, slot reminders, the 20:30 evening nudge, the Sunday 19:00 summary and planning-prep messages all follow it. Omit timeZone to read the current one. Change it only when bố or mẹ asks (e.g. they moved, or are travelling for a while); it applies to both of them.",
  inputSchema: z.object({
    timeZone: z
      .string()
      .optional()
      .describe('IANA time zone name, e.g. "Asia/Ho_Chi_Minh" (Việt Nam), "Europe/Berlin" (Đức), "Asia/Tokyo"'),
  }),
  async execute({ timeZone }) {
    if (!timeZone) return { timeZone: await getTimeZone() };
    return setTimeZone(timeZone);
  },
});
