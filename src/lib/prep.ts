import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db";
import { callName } from "./plan";
import { addDays, type LocalDate } from "../scoring/dates";

/**
 * Preparation for the yearly planning meeting: each partner talks privately with
 * Đô Đô in a Telegram DM, and Đô Đô keeps short notes per topic. The notes stay
 * private to their author on Telegram; Claude reads all of them with
 * `pnpm plan prep:notes` at the meeting.
 */

export const PREP_TOPICS = ["look_back", "energy", "own_1", "own_2", "gift", "shared", "rewards"] as const;
export type PrepTopic = (typeof PREP_TOPICS)[number];

/** Vietnamese labels, in the order the conversation usually goes. */
export const PREP_TOPIC_LABELS: Record<PrepTopic, string> = {
  look_back: "Nhìn lại năm qua",
  energy: "Năng lượng & thời gian",
  own_1: "Mục tiêu riêng 1",
  own_2: "Mục tiêu riêng 2",
  gift: "Mục tiêu tặng người kia",
  shared: "Ý tưởng mục tiêu chung",
  rewards: "Phần thưởng & wishlist",
};

export type PrepConfig = {
  /** The plan year being prepared. */
  year: number;
  /** Local date of the planning meeting (YYYY-MM-DD). */
  meetingDate: LocalDate;
  /** How the meeting time is said in messages, e.g. "tối 24/12". */
  meetingLabel: string;
};

export const DEFAULT_PREP_CONFIG: PrepConfig = { year: 2027, meetingDate: "2026-12-24", meetingLabel: "tối 24/12" };

const CONFIG_KEY = "planning_prep";
const ANNOUNCED_KEY = "planning_prep_announced";

const configSchema = z.object({
  year: z.number().int().min(2026).max(2100),
  meetingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  meetingLabel: z.string().min(1),
});

export async function getPrepConfig(): Promise<PrepConfig> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, CONFIG_KEY));
  const parsed = configSchema.partial().safeParse(row?.value);
  return { ...DEFAULT_PREP_CONFIG, ...(parsed.success ? parsed.data : {}) };
}

/** Changes the preparation settings; omitted fields keep their current value. */
export async function setPrepConfig(input: unknown): Promise<PrepConfig> {
  const next = configSchema.parse({ ...(await getPrepConfig()), ...configSchema.partial().strict().parse(input) });
  await upsertSetting(CONFIG_KEY, next);
  return next;
}

/** Whether the group announcement for this plan year was already posted. */
export async function wasAnnounced(year: number): Promise<boolean> {
  const [row] = await db().select().from(schema.settings).where(eq(schema.settings.key, ANNOUNCED_KEY));
  return (row?.value as { year?: number } | undefined)?.year === year;
}

export async function markAnnounced(year: number): Promise<void> {
  await upsertSetting(ANNOUNCED_KEY, { year, at: new Date().toISOString() });
}

async function upsertSetting(key: string, value: unknown) {
  await db()
    .insert(schema.settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

export async function savePrepNote(input: { personId: number; year: number; topic: PrepTopic; content: string; done?: boolean }) {
  if (!PREP_TOPICS.includes(input.topic)) throw new Error(`Unknown topic ${input.topic}. Use one of: ${PREP_TOPICS.join(", ")}.`);
  const content = input.content.trim();
  if (!content) throw new Error("content is empty.");
  const values = { content, done: input.done ?? false, updatedAt: new Date() };
  const [row] = await db()
    .insert(schema.prepNotes)
    .values({ personId: input.personId, year: input.year, topic: input.topic, ...values })
    .onConflictDoUpdate({ target: [schema.prepNotes.personId, schema.prepNotes.year, schema.prepNotes.topic], set: values })
    .returning();
  return row;
}

export async function prepNotesFor(personId: number, year: number) {
  return db()
    .select()
    .from(schema.prepNotes)
    .where(and(eq(schema.prepNotes.personId, personId), eq(schema.prepNotes.year, year)))
    .orderBy(asc(schema.prepNotes.id));
}

/** Every partner's notes for a year, grouped by person, in topic order. For Claude at the meeting. */
export async function allPrepNotes(year: number) {
  const [people, notes] = await Promise.all([
    db().select().from(schema.people).orderBy(asc(schema.people.id)),
    db().select().from(schema.prepNotes).where(eq(schema.prepNotes.year, year)),
  ]);
  return people.map((p) => ({
    person: { id: p.id, name: p.name, callName: callName(p) },
    notes: PREP_TOPICS.flatMap((topic) => {
      const n = notes.find((x) => x.personId === p.id && x.topic === topic);
      return n ? [{ topic, label: PREP_TOPIC_LABELS[topic], done: n.done, content: n.content, updatedAt: n.updatedAt.toISOString() }] : [];
    }),
  }));
}

export type PrepProgress = {
  personId: number;
  name: string;
  telegramUserId: string | null;
  done: PrepTopic[];
  started: PrepTopic[];
  lastUpdate: Date | null;
};

/** Per-person progress (topics only, never content), for the group status and nudges. */
export async function prepProgress(year: number): Promise<PrepProgress[]> {
  const [people, notes] = await Promise.all([
    db().select().from(schema.people).orderBy(asc(schema.people.id)),
    db().select().from(schema.prepNotes).where(eq(schema.prepNotes.year, year)),
  ]);
  return people.map((p) => {
    const mine = notes.filter((n) => n.personId === p.id);
    const last = mine.reduce<Date | null>((d, n) => (!d || n.updatedAt > d ? n.updatedAt : d), null);
    return {
      personId: p.id,
      name: callName(p),
      telegramUserId: p.telegramUserId,
      done: PREP_TOPICS.filter((t) => mine.some((n) => n.topic === t && n.done)),
      started: PREP_TOPICS.filter((t) => mine.some((n) => n.topic === t && !n.done)),
      lastUpdate: last,
    };
  });
}

// ---------------------------------------------------------------------------
// Pure helpers (tested in prep.test.ts)

/** Whole days from `today` to the meeting; 0 on the day, negative after. */
export function daysUntil(today: LocalDate, meetingDate: LocalDate): number {
  return Math.round((Date.parse(`${meetingDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Days before the meeting when Đô Đô writes privately to whoever has topics left. */
export const DM_NUDGE_DAYS = [12, 9, 6, 3, 1];
/** Days before the meeting when Đô Đô posts the progress (topics only) in the group. */
export const GROUP_STATUS_DAYS = [7, 2];

export type PrepAction = "announce" | "dm_nudge" | "group_status" | "meeting_day";

/**
 * What the hourly preparation schedule should do at this local hour. The
 * announcement goes out at the first daytime hour after the config exists
 * and stays pending until it was sent once.
 */
export function prepActions(opts: { daysLeft: number; localHour: number; announced: boolean }): PrepAction[] {
  const { daysLeft, localHour, announced } = opts;
  if (daysLeft < 0) return [];
  const out: PrepAction[] = [];
  if (!announced && daysLeft > 0 && localHour >= 9 && localHour <= 21) out.push("announce");
  if (daysLeft === 0 && localHour === 17) out.push("meeting_day");
  if (GROUP_STATUS_DAYS.includes(daysLeft) && localHour === 20) out.push("group_status");
  if (DM_NUDGE_DAYS.includes(daysLeft) && localHour === 19) out.push("dm_nudge");
  return out;
}

/** A nudge goes only to someone with topics left who hasn't talked to Đô Đô in the last 20 hours. */
export function needsNudge(p: Pick<PrepProgress, "done" | "lastUpdate">, now: Date): boolean {
  if (p.done.length >= PREP_TOPICS.length) return false;
  return !p.lastUpdate || now.getTime() - p.lastUpdate.getTime() > 20 * 3_600_000;
}

export function startLink(botUsername: string | undefined): string {
  return botUsername ? `https://t.me/${botUsername}?start=chuanbi` : "chat riêng với Đô Đô";
}

export function formatAnnouncement(cfg: PrepConfig, botUsername: string | undefined): string {
  const lastDay = addDays(cfg.meetingDate, -1).slice(8, 10) + "/" + cfg.meetingDate.slice(5, 7);
  return [
    `😽 Meo~ Bố mẹ ơi, ${cfg.meetingLabel} mình ngồi lập kế hoạch ${cfg.year} rồi nè!`,
    "",
    "Để buổi đó nhẹ nhàng và vui, mỗi người sẽ trò chuyện riêng với Đô Đô trước. Không phải điền form đâu: con hỏi từng câu nhỏ, kiểu \"tấm ảnh nào năm nay làm bố/mẹ cười?\", rồi mình cùng nghĩ dần ra.",
    "",
    "Đến buổi họp, mỗi người mang theo:",
    "🌱 2 điều muốn làm cho riêng mình",
    "🎁 1 món quà-mục tiêu muốn tặng người kia (bí mật, đến hôm đó mới mở 🤫)",
    "🤝 vài ý tưởng cho 2 mục tiêu chung",
    "🍰 vài món muốn có trong wishlist phần thưởng",
    "",
    `Bắt đầu ở đây (chat riêng, chỉ bố hoặc mẹ với Đô Đô): ${startLink(botUsername)}`,
    `Mỗi lần 10–15 phút là đủ, chia ra vài tối trước ${lastDay}. Chuyện trong chat riêng là bí mật của mỗi người, con không kể cho ai đâu 🐾`,
  ].join("\n");
}

export function formatGroupStatus(cfg: PrepConfig, daysLeft: number, progress: PrepProgress[], botUsername: string | undefined): string {
  const lines = [`🐾 Meo~ Còn ${daysLeft} ngày nữa là đến buổi lập kế hoạch ${cfg.year} (${cfg.meetingLabel}) rồi nè. Con báo tiến độ chuẩn bị xíu nha:`, ""];
  for (const p of progress) {
    const n = p.done.length;
    const state = n === 0 && p.started.length === 0 ? "chưa bắt đầu" : n >= PREP_TOPICS.length ? "xong hết rồi ✨" : `${n}/${PREP_TOPICS.length} phần`;
    lines.push(`• ${p.name}: ${state}`);
  }
  lines.push("", `Không cần vội đâu, mỗi tối nói chuyện với con một chút là kịp. Con chờ ở chat riêng nè 😽 ${startLink(botUsername)}`);
  return lines.join("\n");
}

export function formatMeetingDay(cfg: PrepConfig, progress: PrepProgress[]): string {
  const ready = progress.every((p) => p.done.length >= PREP_TOPICS.length);
  return [
    `🎄 Tối nay lập kế hoạch ${cfg.year} nè bố mẹ! 😽`,
    "",
    "Gợi ý cho buổi tối:",
    "1. Mỗi người kể 2 điều muốn làm cho riêng mình",
    "2. Mở quà: tặng nhau mục tiêu 🎁 (người nhận tự đặt mức tối thiểu/mục tiêu)",
    "3. Chọn 2 mục tiêu chung từ ý tưởng của cả hai",
    "4. Chốt lịch tuần, ngân sách quỹ thưởng, wishlist",
    "",
    ready ? "Hai người chuẩn bị xong hết rồi, giỏi quá! Mở Claude cùng ghi chú chuẩn bị là bắt đầu được 🐾" : "Phần nào chưa kịp chuẩn bị thì nghĩ cùng nhau tối nay cũng được, không sao đâu 🐾",
  ].join("\n");
}

/** Deletes one person's prep notes for a year, e.g. after a trial run. Returns how many were removed. */
export async function clearPrepNotes(personId: number, year: number): Promise<{ deleted: number }> {
  const rows = await db()
    .delete(schema.prepNotes)
    .where(and(eq(schema.prepNotes.personId, personId), eq(schema.prepNotes.year, year)))
    .returning({ id: schema.prepNotes.id });
  return { deleted: rows.length };
}
