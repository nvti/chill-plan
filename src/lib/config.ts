import { DEFAULT_FUND_RULES, type FundRules } from "../scoring/rules";

/** Household time zone: weeks, reminders and the Sunday summary use it. */
export function timeZone(): string {
  return process.env.APP_TIMEZONE || "Europe/Berlin";
}

/** The Telegram group chat with both partners and the bot. */
export function groupChatId(): string | undefined {
  return process.env.TELEGRAM_GROUP_CHAT_ID || undefined;
}

/** Telegram user ids allowed to talk to the bot (comma separated). */
export function allowedTelegramUserIds(): Set<string> {
  return new Set(
    (process.env.TELEGRAM_ALLOWED_USER_IDS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export function fundRulesFromEnv(): FundRules {
  const budget = Number(process.env.REWARD_MONTHLY_BUDGET_EUR);
  const points = Number(process.env.REWARD_POINTS_FOR_FULL_BUDGET);
  return {
    monthlyBudgetCents: Number.isFinite(budget) && budget > 0 ? Math.round(budget * 100) : DEFAULT_FUND_RULES.monthlyBudgetCents,
    pointsForFullBudget: Number.isFinite(points) && points > 0 ? points : DEFAULT_FUND_RULES.pointsForFullBudget,
  };
}
