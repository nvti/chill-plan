/**
 * CLI for Claude (or a human) to read and edit the plan directly in the DB.
 * Every command prints JSON. Writes go through src/lib/plan.ts so the same
 * validation applies as for the Telegram bot.
 *
 *   pnpm plan <command> [args]
 *
 * Run `pnpm plan help` for the list. JSON arguments can be passed inline
 * or as @path/to/file.json.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import * as plan from "../src/lib/plan";
import * as settings from "../src/lib/settings";
import * as prep from "../src/lib/prep";
import { toLocalDate } from "../src/scoring/dates";

const COMMANDS: Record<string, { usage: string; run: (args: string[]) => Promise<unknown> }> = {
  people: { usage: "people", run: () => plan.listPeople() },
  "person:add": { usage: "person:add <name> [telegramUserId]", run: ([name, tg]) => plan.addPerson(req(name, "name"), tg) },
  "person:nickname": { usage: "person:nickname <personId> <nickname>   (what Đô Đô calls them on Telegram, e.g. Bố / Mẹ)", run: ([id, n]) => plan.setNickname(int(id), req(n, "nickname")) },
  "person:link": { usage: "person:link <personId> <telegramUserId>", run: ([id, tg]) => plan.linkTelegram(int(id), req(tg, "telegramUserId")) },

  plan: { usage: "plan <year> [quarter]", run: ([y, q]) => plan.getPlan({ year: int(y), quarter: q ? int(q) : undefined }) },
  "goal:upsert": {
    usage: `goal:upsert '<json>'   e.g. {"year":2027,"type":"habit","title":"Chạy bộ","ownerId":1,"minPerWeek":2,"targetPerWeek":4,"minText":"2×20'","targetText":"4 lần","keywords":["chạy"]}  (add "id" to update; "shared":true for a shared goal; "sponsorId" for a gifted goal; "targetPerMonth":1 instead of the weekly counts for a monthly habit)`,
    run: ([j]) => plan.upsertGoal(json(j)),
  },
  "schedule:set": {
    usage: `schedule:set <goalId> '<json array>'   e.g. [{"weekday":2,"at":"06:30","place":"công viên"},{"weekday":7,"at":"08:00"}]  (replaces all slots; weekday 1=Mon…7=Sun)`,
    run: ([g, j]) => plan.setSchedule(int(g), json(j)),
  },
  "date:add": { usage: "date:add <goalId> <YYYY-MM-DD> [HH:MM] [place]   (one-off date in the calendar, e.g. a workshop)", run: ([g, d, t, p]) => plan.addDate({ goalId: int(g), date: req(d, "date"), at: t, place: p }) },
  "date:remove": { usage: "date:remove <goalId> <YYYY-MM-DD>", run: ([g, d]) => plan.removeDate(int(g), req(d, "date")) },
  "monthly:gaps": { usage: "monthly:gaps [date]   (monthly habits neither done nor in the calendar that month)", run: async ([d]) => plan.monthlyGaps(d ?? (await today())) },
  "milestone:upsert": {
    usage: `milestone:upsert '<json>'   e.g. {"goalId":5,"title":"Chọn khóa học","dueMonth":"2027-02-01"}  (add "id" to update, "done":true to tick)`,
    run: ([j]) => plan.upsertMilestone(json(j)),
  },

  progress: { usage: "progress [from YYYY-MM-DD] [to YYYY-MM-DD]   (defaults to this week)", run: async ([f, t]) => plan.getProgress({ from: f ?? (await today()), to: t ?? f ?? (await today()) }) },
  checkins: { usage: "checkins [from] [to]   (defaults to today)", run: async ([f, t]) => plan.listCheckIns({ from: f ?? (await today()), to: t ?? f ?? (await today()) }) },
  "checkin:add": {
    usage: `checkin:add '<json>'   e.g. {"goalId":1,"personId":1,"level":"target","note":"quên check-in","doneAt":"2027-01-05T06:30:00+01:00"}`,
    run: ([j]) => {
      const x = json<{ goalId: number; personId: number; level: "min" | "target"; note?: string; doneAt?: string }>(j);
      return plan.recordCheckIn({ ...x, doneAt: x.doneAt ? new Date(x.doneAt) : undefined });
    },
  },
  "checkin:delete": { usage: "checkin:delete <checkInId>", run: ([id]) => plan.deleteCheckIn(int(id)) },
  exemption: { usage: "exemption <personId> [date in week] [reason]", run: async ([p, d, r]) => plan.useExemption(int(p), d ?? (await today()), r) },

  fund: { usage: "fund", run: () => plan.getFund() },
  "fund:rules": { usage: "fund:rules   (money per point and the monthly reference for suggestions, in cents)", run: () => settings.getFundRules() },
  "fund:rules:set": {
    usage: `fund:rules:set '<json>'   e.g. {"monthlyBudgetEur":120,"eurPerPoint":1.5}  (either field may be omitted)`,
    run: ([j]) => settings.setFundRules(json(j)),
  },
  "fund:suggest": { usage: "fund:suggest   (rate at which doing the whole current plan is worth the monthly reference; advice only, changes nothing)", run: async () => (await plan.getFund()).rateSuggestion },
  timezone: { usage: "timezone   (the household time zone every schedule and week uses)", run: async () => ({ timeZone: await settings.getTimeZone() }) },
  "timezone:set": { usage: 'timezone:set <IANA zone>   e.g. Asia/Ho_Chi_Minh', run: ([z]) => settings.setTimeZone(req(z, "time zone")) },
  "fund:unlock": { usage: "fund:unlock [date in week]   (records money moved into the fund for that week; idempotent)", run: async ([d]) => plan.recordWeekUnlock(d ?? (await today())) },
  "fund:spend": { usage: "fund:spend <euros> <note> [wishId]", run: ([e, n, w]) => plan.recordSpend({ amountCents: Math.round(Number(e) * 100), note: req(n, "note"), wishId: w ? int(w) : undefined }) },
  prep: {
    usage: "prep   (planning-meeting preparation: settings, days left, each person's topics done; no content)",
    run: async () => {
      const cfg = await prep.getPrepConfig();
      return { ...cfg, daysLeft: prep.daysUntil(await today(), cfg.meetingDate), announced: await prep.wasAnnounced(cfg.year), progress: await prep.prepProgress(cfg.year) };
    },
  },
  "prep:set": {
    usage: `prep:set '<json>'   e.g. {"year":2027,"meetingDate":"2026-12-24","meetingLabel":"tối 24/12"}  (either field may be omitted)`,
    run: ([j]) => prep.setPrepConfig(json(j)),
  },
  "prep:clear": {
    usage: "prep:clear <personId> [year]   (deletes that person's prep notes, e.g. after trying it out)",
    run: async ([id, y]) => prep.clearPrepNotes(int(id), y ? int(y) : (await prep.getPrepConfig()).year),
  },
  "prep:notes": {
    usage: "prep:notes [year]   (every partner's private prep notes, for the planning meeting itself; the gift stays a surprise until it is opened)",
    run: async ([y]) => prep.allPrepNotes(y ? int(y) : (await prep.getPrepConfig()).year),
  },
  "wish:upsert": { usage: `wish:upsert '<json>'   e.g. {"title":"Đèn phòng khách","priceCents":8000}  (add "id" to update, "status":"agreed")`, run: ([j]) => plan.upsertWish(json(j)) },
};

async function today() {
  return toLocalDate(new Date(), await settings.getTimeZone());
}
function req(v: string | undefined, name: string): string {
  if (!v) throw new Error(`Missing ${name}.`);
  return v;
}
function int(v: string | undefined): number {
  const n = Number(v);
  if (!Number.isInteger(n)) throw new Error(`Expected an integer, got ${v}.`);
  return n;
}
function json<T = any>(v: string | undefined): T {
  const text = req(v, "JSON argument");
  return JSON.parse(text.startsWith("@") ? readFileSync(text.slice(1), "utf8") : text);
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || cmd === "help" || !COMMANDS[cmd]) {
  console.log("Usage: pnpm plan <command> [args]\n");
  for (const c of Object.values(COMMANDS)) console.log(`  ${c.usage}`);
  process.exit(cmd && cmd !== "help" ? 1 : 0);
}
try {
  const result = await COMMANDS[cmd].run(args);
  console.log(JSON.stringify(result, null, 2));
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
