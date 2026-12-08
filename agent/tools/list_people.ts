import { defineTool } from "eve/tools";
import { z } from "zod";
import { listPeople } from "../../src/lib/plan";

export default defineTool({
  description: "List the two partners (id, name). Use the ids as ownerId, sponsorId and personId.",
  inputSchema: z.object({}),
  async execute() {
    const rows = await listPeople();
    return rows.map((p) => ({ id: p.id, name: p.name, linkedToTelegram: Boolean(p.telegramUserId) }));
  },
});
