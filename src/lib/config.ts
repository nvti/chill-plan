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

/**
 * Trial mode: when set to one partner's Telegram user id, Đô Đô talks only to
 * that person, only in their private chat and only about preparing the plan.
 * Nothing is posted in the group. Unset it to go live for both.
 */
export function trialUserId(): string | undefined {
  return process.env.TELEGRAM_TRIAL_USER_ID?.trim() || undefined;
}
