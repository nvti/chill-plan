import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db";
import { DEFAULT_FUND_RULES, type FundRules } from "../scoring/rules";

/**
 * Household settings stored in the `settings` table, so they can change
 * without a redeploy. Edit them with `pnpm plan fund:rules:set`.
 */

const FUND_RULES_KEY = "fund_rules";

const storedFundRules = z.object({
  monthlyBudgetCents: z.number().int().positive(),
  pointsForFullBudget: z.number().int().positive(),
});

/** Reward fund rules; falls back to the defaults when nothing is stored. */
export async function getFundRules(): Promise<FundRules> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, FUND_RULES_KEY));
  const parsed = storedFundRules.partial().safeParse(row?.value);
  return { ...DEFAULT_FUND_RULES, ...(parsed.success ? parsed.data : {}) };
}

const fundRulesInput = z
  .object({
    /** Monthly reward budget in euros. */
    monthlyBudgetEur: z.number().positive().optional(),
    /** Points that unlock the whole monthly budget. */
    pointsForFullBudget: z.number().int().positive().optional(),
  })
  .strict()
  .refine((x) => x.monthlyBudgetEur !== undefined || x.pointsForFullBudget !== undefined, {
    message: "Give monthlyBudgetEur and/or pointsForFullBudget.",
  });

/**
 * Changes the reward fund rules; omitted fields keep their current value.
 * Unlocks already recorded in `fund_ledger` keep their amounts; derived
 * figures (unlocks not yet recorded, wish points) use the new rules.
 */
export async function setFundRules(input: unknown): Promise<FundRules> {
  const x = fundRulesInput.parse(input);
  const current = await getFundRules();
  const next: FundRules = storedFundRules.parse({
    monthlyBudgetCents: x.monthlyBudgetEur !== undefined ? Math.round(x.monthlyBudgetEur * 100) : current.monthlyBudgetCents,
    pointsForFullBudget: x.pointsForFullBudget ?? current.pointsForFullBudget,
  });
  await db()
    .insert(schema.settings)
    .values({ key: FUND_RULES_KEY, value: next })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}
