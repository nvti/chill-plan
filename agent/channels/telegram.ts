import { defaultTelegramAuth, telegramChannel } from "eve/channels/telegram";
import { allowedTelegramUserIds, groupChatId, trialUserId } from "../../src/lib/config";

/**
 * Telegram: the couple's group chat (both partners + bot) and private chats
 * with the bot. Unlike the default group filter, the bot reads every message
 * from the two partners in the group, so a photo with a caption is enough to
 * check in; the agent calls no_reply for chit-chat.
 */
export default telegramChannel({
  botUsername: process.env.TELEGRAM_BOT_USERNAME,
  // Two people share the group session: queue instead of merging their messages.
  turnPolicy: "queue",
  uploadPolicy: { allowedMediaTypes: ["image/*"], maxBytes: 15 * 1024 * 1024 },
  onMessage(ctx, message) {
    const from = message.from;
    if (!from || from.isBot) return null;
    if (!allowedTelegramUserIds().has(String(from.id))) return null;
    // Trial mode: only the trial user's private chat reaches the agent.
    const trial = trialUserId();
    if (trial && (String(from.id) !== trial || message.chat.type !== "private")) return null;
    const isGroup = message.chat.type === "group" || message.chat.type === "supergroup";
    if (isGroup && String(message.chat.id) !== groupChatId()) return null;
    if (!message.text.trim() && !message.caption.trim() && message.attachments.length === 0) return null;
    void ctx.telegram.startTyping();
    return { auth: defaultTelegramAuth(message) };
  },
});
