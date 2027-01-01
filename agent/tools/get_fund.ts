import { defineTool } from "eve/tools";
import { z } from "zod";
import { getFund } from "../../src/lib/plan";

export default defineTool({
  description:
    "Reward fund: balance (cents) of real money moved into the 'Quỹ thưởng' pot, conversion rules, a suggested money-per-point rate for the current plan (advice only: the rate changes only when the couple decide, with Claude), recent ledger entries, and the wishlist with points needed and progress. Spending needs both partners to agree.",
  inputSchema: z.object({}),
  async execute() {
    const f = await getFund();
    return { ...f, recent: f.recent.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })), wishes: f.wishes.map((w) => ({ ...w, createdAt: w.createdAt.toISOString() })) };
  },
});
