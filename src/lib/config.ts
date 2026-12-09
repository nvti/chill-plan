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

/** Bố's Telegram user id: the default trial user. */
const DEFAULT_TRIAL_USER_ID = "550974023";

/**
 * Trial mode: Đô Đô talks only to one partner, only in their private chat and
 * only about preparing the plan; nothing is posted in the group. On by default
 * for bố (550974023). TELEGRAM_TRIAL_USER_ID picks another user id; set it to
 * "off" to go live for both.
 */
export function trialUserId(): string | undefined {
  const v = process.env.TELEGRAM_TRIAL_USER_ID?.trim();
  if (!v) return DEFAULT_TRIAL_USER_ID;
  return v.toLowerCase() === "off" ? undefined : v;
}
