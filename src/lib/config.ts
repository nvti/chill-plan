/**
 * Fallback household time zone, used until one is saved in `settings` (see
 * getTimeZone in src/lib/settings.ts, which everything should call instead).
 */
export function defaultTimeZone(): string {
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
 * Trial mode: Đô Đô talks only to one partner, only in their private chat and
 * only about preparing the plan; nothing is posted in the group. Off by default
 * (live for both). Set TELEGRAM_TRIAL_USER_ID to a Telegram user id to turn it
 * on for that person; empty or "off" keeps it off.
 */
export function trialUserId(): string | undefined {
  const v = process.env.TELEGRAM_TRIAL_USER_ID?.trim();
  if (!v || v.toLowerCase() === "off") return undefined;
  return v;
}
