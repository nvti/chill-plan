import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db";
import { DEFAULT_FUND_RULES, type FundRules } from "../scoring/rules";
import { defaultTimeZone } from "./config";

/**
 * Household settings stored in the `settings` table, so they can change
 * without a redeploy. Edit them with `pnpm plan fund:rules:set` and
 * `pnpm plan timezone:set`, or ask Đô Đô to change the time zone.
 */

const FUND_RULES_KEY = "fund_rules";

const storedFundRules = z.object({
  monthlyBudgetCents: z.number().int().positive(),
  centsPerPoint: z.number().int().positive(),
});

/** Reward fund rules; falls back to the defaults when nothing is stored. */
export async function getFundRules(): Promise<FundRules> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, FUND_RULES_KEY));
  const parsed = storedFundRules.partial().safeParse(row?.value);
  return { ...DEFAULT_FUND_RULES, ...(parsed.success ? parsed.data : {}) };
}

const fundRulesInput = z
  .object({
    /** What a fully done month should be worth, in euros; only used to suggest a rate. */
    monthlyBudgetEur: z.number().positive().optional(),
    /** Euros one point unlocks. */
    eurPerPoint: z.number().min(0.01).optional(),
  })
  .strict()
  .refine((x) => x.monthlyBudgetEur !== undefined || x.eurPerPoint !== undefined, {
    message: "Give monthlyBudgetEur and/or eurPerPoint.",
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
    centsPerPoint: x.eurPerPoint !== undefined ? Math.round(x.eurPerPoint * 100) : current.centsPerPoint,
  });
  await db()
    .insert(schema.settings)
    .values({ key: FUND_RULES_KEY, value: next })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}

const TIME_ZONE_KEY = "time_zone";
const TIME_ZONE_CACHE_MS = 60_000;
let tzCache: { value: string; at: number } | undefined;

/** The zone as given, once Intl accepts it (any letter case), or an error for an unknown zone. */
export function canonicalTimeZone(tz: string): string {
  const v = tz.trim();
  if (!v) throw new Error("Time zone is empty.");
  try {
    // Keep the name as given: resolvedOptions() can turn Asia/Ho_Chi_Minh into the old alias Asia/Saigon.
    new Intl.DateTimeFormat("en-US", { timeZone: v });
    return v;
  } catch {
    throw new Error(`Unknown time zone "${tz}". Use an IANA name such as "Asia/Ho_Chi_Minh" or "Europe/Berlin".`);
  }
}

/**
 * Household time zone: weeks, check-in days, reminders and every schedule use
 * it. Stored in `settings`; falls back to APP_TIMEZONE, then Europe/Berlin.
 * Cached for a minute per instance so the 15-minute schedules stay cheap.
 */
export async function getTimeZone(): Promise<string> {
  if (tzCache && Date.now() - tzCache.at < TIME_ZONE_CACHE_MS) return tzCache.value;
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, TIME_ZONE_KEY));
  let value = defaultTimeZone();
  if (typeof row?.value === "string") {
    try {
      value = canonicalTimeZone(row.value);
    } catch {
      // A bad stored value keeps the fallback rather than breaking every schedule.
    }
  }
  tzCache = { value, at: Date.now() };
  return value;
}

/** Saves the household time zone and returns the previous and new value. */
export async function setTimeZone(tz: string): Promise<{ previous: string; timeZone: string; localTimeNow: string }> {
  const next = canonicalTimeZone(tz);
  const previous = await getTimeZone();
  await db()
    .insert(schema.settings)
    .values({ key: TIME_ZONE_KEY, value: next })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: next, updatedAt: new Date() } });
  tzCache = { value: next, at: Date.now() };
  const localTimeNow = new Intl.DateTimeFormat("vi-VN", { timeZone: next, dateStyle: "full", timeStyle: "short" }).format(new Date());
  return { previous, timeZone: next, localTimeNow };
}
