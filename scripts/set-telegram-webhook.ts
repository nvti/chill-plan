/**
 * Registers the Telegram webhook (portable credentials). Usage:
 *   APP_URL=https://chill-plan.vercel.app npm run telegram:webhook
 */
import "dotenv/config";

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET_TOKEN;
const appUrl = process.env.APP_URL;
if (!token || !secret || !appUrl) {
  console.error("Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET_TOKEN and APP_URL.");
  process.exit(1);
}
const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ url: `${appUrl}/eve/v1/telegram`, secret_token: secret, allowed_updates: ["message", "callback_query"] }),
});
console.log(res.status, await res.text());
