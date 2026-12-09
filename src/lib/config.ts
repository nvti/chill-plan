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
