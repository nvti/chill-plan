import { and, asc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { addDays, isoWeekday, type LocalDate, monthOf, toLocalDate, weekStartOf } from "../scoring/dates";
import { DEFAULT_RULES } from "../scoring/rules";
import { type ScoringGoal, maxMonthPoints, scoreWeeks, suggestFundRate, unlocksByWeek, type WeekScore } from "../scoring/score";
import { monthlyStatus } from "./monthly";
import { getFundRules, getTimeZone } from "./settings";

const { people, goals, schedules, milestones, checkIns, exemptions, fundLedger, wishes } = schema;

/**
 * Data access shared by the Telegram agent tools, the plan CLI (scripts/plan.ts), schedules and the
 * web UI. Keep business rules here or in src/scoring, not in the tools.
 */

export async function listPeople() {
  return db().select().from(people).orderBy(asc(people.id));
}

/** What Đô Đô calls a person in Telegram messages ("Bố", "Mẹ"), falling back to their name. */
export function callName(p: { name: string; nickname?: string | null }): string {
  return p.nickname?.trim() || p.name;
}

export async function setNickname(personId: number, nickname: string | null) {
  const [row] = await db().update(people).set({ nickname: nickname?.trim() || null }).where(eq(people.id, personId)).returning();
  if (!row) throw new Error(`Person ${personId} not found.`);
  return row;
}

export async function personByTelegramId(telegramUserId: string) {
  const [p] = await db().select().from(people).where(eq(people.telegramUserId, telegramUserId));
  return p;
}

export async function getPlan(opts: { year: number; quarter?: number }) {
  // One round trip: the slots and milestones pick the year's goals themselves.
  const ids = db().select({ id: goals.id }).from(goals).where(eq(goals.year, opts.year));
  const [rows, slots, steps] = await Promise.all([
    db().select().from(goals).where(eq(goals.year, opts.year)).orderBy(asc(goals.id)),
    db().select().from(schedules).where(inArray(schedules.goalId, ids)),
    db().select().from(milestones).where(inArray(milestones.goalId, ids)).orderBy(asc(milestones.sortOrder)),
  ]);
  const list = opts.quarter ? rows.filter((g) => g.quarter === null || g.quarter === opts.quarter) : rows;
  return list.map((g) => ({
    ...g,
    schedules: slots.filter((s) => s.goalId === g.id),
    milestones: steps.filter((m) => m.goalId === g.id),
  }));
}

export type GoalInput = {
  id?: number;
  year: number;
  quarter?: number | null;
  type: "habit" | "project";
  title: string;
  direction?: string | null;
  ownerId?: number | null;
  sponsorId?: number | null;
  shared?: boolean;
  minText?: string | null;
  targetText?: string | null;
  minPerWeek?: number | null;
  targetPerWeek?: number | null;
  targetPerMonth?: number | null;
  keywords?: string[];
  status?: "active" | "paused" | "done" | "dropped";
  startsOn?: string | null;
};

export async function upsertGoal(input: GoalInput) {
  const shared = input.shared ?? false;
  if (!shared && !input.ownerId && !input.id) throw new Error("A goal that is not shared needs an ownerId.");
  if (input.sponsorId && input.sponsorId === input.ownerId) throw new Error("The sponsor must be the other person.");
  if (input.type === "habit" && input.minPerWeek != null && input.targetPerWeek != null && input.targetPerWeek < input.minPerWeek) {
    throw new Error("targetPerWeek must be at least minPerWeek.");
  }
  if (input.targetPerMonth != null) {
    if (input.type !== "habit") throw new Error("targetPerMonth is only for habits.");
    if (!Number.isInteger(input.targetPerMonth) || input.targetPerMonth < 1) throw new Error("targetPerMonth must be a whole number of at least 1.");
    if (input.minPerWeek != null || input.targetPerWeek != null) throw new Error("A habit is either weekly (minPerWeek/targetPerWeek) or monthly (targetPerMonth), not both.");
  }
  const { id, ...values } = input;
  if (id) {
    const [row] = await db()
      .update(goals)
      .set({ ...values, shared, ownerId: shared ? null : values.ownerId, updatedAt: new Date() })
      .where(eq(goals.id, id))
      .returning();
    if (!row) throw new Error(`Goal ${id} not found.`);
    return row;
  }
  const [row] = await db()
    .insert(goals)
    .values({ ...values, shared, ownerId: shared ? null : values.ownerId, keywords: values.keywords ?? [] })
    .returning();
  return row;
}

export type SlotInput = { weekday: number; at: string; place?: string | null; personId?: number | null; remindBeforeMin?: number };

/** Replaces a goal's weekly slots; one-off dates stay. */
export async function setSchedule(goalId: number, slots: SlotInput[]) {
  await db().delete(schedules).where(and(eq(schedules.goalId, goalId), isNull(schedules.onDate)));
  if (slots.length === 0) return [];
  return db()
    .insert(schedules)
    .values(slots.map((s) => ({ goalId, weekday: s.weekday, at: s.at, place: s.place ?? null, personId: s.personId ?? null, remindBeforeMin: s.remindBeforeMin ?? 30 })))
    .returning();
}

/** Puts a one-off date for a goal in the calendar. The same date again updates its time and place. */
export async function addDate(input: { goalId: number; date: LocalDate; at?: string; place?: string | null }) {
  const parsed = new Date(`${input.date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== input.date) throw new Error(`"${input.date}" is not a date (YYYY-MM-DD).`);
  const [goal] = await db().select().from(goals).where(eq(goals.id, input.goalId));
  if (!goal || goal.status !== "active") throw new Error(`Goal ${input.goalId} is not an active goal.`);
  await db().delete(schedules).where(and(eq(schedules.goalId, input.goalId), eq(schedules.onDate, input.date)));
  const [row] = await db()
    .insert(schedules)
    .values({ goalId: input.goalId, weekday: isoWeekday(input.date), onDate: input.date, at: input.at ?? "09:00", place: input.place ?? null })
    .returning();
  return row;
}

export async function removeDate(goalId: number, date: LocalDate) {
  const [row] = await db().delete(schedules).where(and(eq(schedules.goalId, goalId), eq(schedules.onDate, date))).returning();
  if (!row) throw new Error(`Goal ${goalId} has nothing in the calendar on ${date}.`);
  return row;
}

/** Monthly habits that this month are neither done nor in the calendar. */
export async function monthlyGaps(today: LocalDate) {
  const tz = await getTimeZone();
  const month = monthOf(today);
  const [ppl, rows] = await Promise.all([
    listPeople(),
    db().select().from(goals).where(and(eq(goals.status, "active"), eq(goals.type, "habit"), isNotNull(goals.targetPerMonth))),
  ]);
  if (rows.length === 0) return [];
  const ids = rows.map((g) => g.id);
  const [cis, dated] = await Promise.all([
    db()
      .select()
      .from(checkIns)
      .where(and(inArray(checkIns.goalId, ids), gte(checkIns.doneAt, new Date(`${addDays(`${month}-01`, -1)}T00:00:00Z`)))),
    db().select().from(schedules).where(and(inArray(schedules.goalId, ids), eq(schedules.active, true), isNotNull(schedules.onDate))),
  ]);
  return rows
    .map((g) => {
      const who = ppl.filter((p) => g.shared || p.id === g.ownerId);
      const status = monthlyStatus({
        today,
        targetPerMonth: g.targetPerMonth ?? 0,
        startsOn: g.startsOn,
        people: who.map((p) => p.id),
        checkIns: cis.filter((c) => c.goalId === g.id).map((c) => ({ personId: c.personId, day: toLocalDate(c.doneAt, tz) })),
        dates: dated.filter((s) => s.goalId === g.id).map((s) => s.onDate ?? ""),
      });
      return { goalId: g.id, goal: g.title, who: who.map(callName).join(" và "), ...status };
    })
    .filter((x) => x.missing > 0);
}

export async function activeGoalsFor(personId: number) {
  const year = Number(toLocalDate(new Date(), await getTimeZone()).slice(0, 4));
  const rows = await db()
    .select()
    .from(goals)
    .where(and(eq(goals.year, year), eq(goals.status, "active")));
  return rows.filter((g) => g.shared || g.ownerId === personId);
}

export async function recordCheckIn(input: {
  goalId: number;
  personId: number;
  level: "min" | "target";
  note?: string | null;
  photoPath?: string | null;
  doneAt?: Date;
  source?: { chatId?: string; messageId?: string };
}) {
  // Idempotent per Telegram message: a retried tool call must not double count.
  if (input.source?.messageId) {
    const [existing] = await db()
      .select()
      .from(checkIns)
      .where(
        and(
          eq(checkIns.goalId, input.goalId),
          eq(checkIns.personId, input.personId),
          sql`${checkIns.source}->>'messageId' = ${input.source.messageId}`,
        ),
      );
    if (existing) return { checkIn: existing, duplicate: true };
  }
  const [goal] = await db().select().from(goals).where(eq(goals.id, input.goalId));
  if (!goal) throw new Error(`Goal ${input.goalId} not found.`);
  if (!goal.shared && goal.ownerId !== input.personId) throw new Error("This goal belongs to the other person.");
  const [row] = await db()
    .insert(checkIns)
    .values({ ...input, doneAt: input.doneAt ?? new Date() })
    .returning();
  return { checkIn: row, duplicate: false };
}

export async function useExemption(personId: number, weekStart: LocalDate, reason?: string) {
  const ws = weekStartOf(weekStart);
  const month = monthOf(ws);
  const used = await db()
    .select()
    .from(exemptions)
    .where(and(eq(exemptions.personId, personId), gte(exemptions.weekStart, `${month}-01`), lt(exemptions.weekStart, nextMonth(month))));
  if (used.some((e) => e.weekStart === ws)) return { ok: true as const, alreadyUsed: true };
  if (used.length >= DEFAULT_RULES.exemptionsPerMonth) {
    return { ok: false as const, reason: `Đã dùng ${used.length} thẻ miễn trong tháng ${month}.` };
  }
  await db().insert(exemptions).values({ personId, weekStart: ws, reason });
  return { ok: true as const, alreadyUsed: false };
}

function nextMonth(month: string): LocalDate {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

function toScoringGoal(g: typeof goals.$inferSelect, tz: string): ScoringGoal {
  return {
    id: g.id,
    title: g.title,
    type: g.type,
    status: g.status,
    ownerId: g.ownerId,
    sponsorId: g.sponsorId,
    shared: g.shared,
    minPerWeek: g.minPerWeek,
    targetPerWeek: g.targetPerWeek,
    targetPerMonth: g.targetPerMonth,
    startsOn: g.startsOn ?? toLocalDate(g.createdAt, tz),
  };
}

/** Weekly scores derived from check-ins for the weeks between `from` and `to`. */
export async function getProgress(opts: { from: LocalDate; to: LocalDate }) {
  const tz = await getTimeZone();
  const [ppl, goalRows] = await Promise.all([listPeople(), db().select().from(goals)]);
  const scoring = goalRows.map((g) => toScoringGoal(g, tz));
  const earliest = scoring.reduce((m, g) => (g.startsOn < m ? g.startsOn : m), opts.from);
  // One day of slack on each side for time-zone offsets.
  const [cis, ex, fund] = await Promise.all([
    db()
      .select()
      .from(checkIns)
      .where(and(gte(checkIns.doneAt, new Date(`${addDays(earliest, -1)}T00:00:00Z`)), lt(checkIns.doneAt, new Date(`${addDays(opts.to, 8)}T00:00:00Z`)))),
    db().select().from(exemptions),
    getFundRules(),
  ]);
  const weeks = scoreWeeks({
    people: ppl.map((p) => p.id),
    goals: scoring,
    checkIns: cis.map((c) => ({ goalId: c.goalId, personId: c.personId, doneAt: c.doneAt, level: c.level })),
    exemptions: ex,
    timeZone: tz,
    from: opts.from,
    to: opts.to,
  });
  const unlocks = unlocksByWeek(weeks, fund);
  const goalTitle = new Map(goalRows.map((g) => [g.id, g.title]));
  const personName = new Map(ppl.map((p) => [p.id, p.name]));
  const personCall = new Map(ppl.map((p) => [p.id, callName(p)]));
  return weeks.map((w, i) => ({
    ...w,
    unlockCents: unlocks[i].cents,
    habits: w.habits.map((h) => ({ ...h, goal: goalTitle.get(h.goalId), person: personName.get(h.personId), callName: personCall.get(h.personId) })),
    monthly: w.monthly.map((m) => ({ ...m, goal: goalTitle.get(m.goalId), person: personName.get(m.personId), callName: personCall.get(m.personId) })),
  }));
}

export async function getFund() {
  const [ledger, wishList, fund, goalRows, ppl, tz] = await Promise.all([
    db().select().from(fundLedger).orderBy(asc(fundLedger.createdAt)),
    db().select().from(wishes).orderBy(asc(wishes.id)),
    getFundRules(),
    db().select().from(goals),
    listPeople(),
    getTimeZone(),
  ]);
  const maxPoints = maxMonthPoints(goalRows.map((g) => toScoringGoal(g, tz)), ppl.map((p) => p.id));
  const balanceCents = ledger.reduce((s, e) => s + (e.kind === "spend" ? -Math.abs(e.amountCents) : e.amountCents), 0);
  return {
    balanceCents,
    rules: fund,
    /** Advice only: the couple decide when to change the rate. */
    rateSuggestion: suggestFundRate(maxPoints, fund),
    recent: ledger.slice(-10),
    wishes: wishList.map((w) => ({
      ...w,
      pointsNeeded: Math.ceil(w.priceCents / fund.centsPerPoint),
      progress: w.priceCents > 0 ? Math.min(1, balanceCents / w.priceCents) : 1,
    })),
  };
}

/** Records the money unlocked for a finished week (after the Sunday meeting). Idempotent per week. */
export async function recordWeekUnlock(weekStart: LocalDate) {
  const ws = weekStartOf(weekStart);
  const [existing] = await db()
    .select()
    .from(fundLedger)
    .where(and(eq(fundLedger.kind, "unlock"), eq(fundLedger.weekStart, ws)));
  if (existing) return { entry: existing, duplicate: true };
  const weeks = await getProgress({ from: ws, to: ws });
  const w = weeks.find((x) => x.weekStart === ws);
  if (!w) throw new Error(`No score for week ${ws}.`);
  const [entry] = await db()
    .insert(fundLedger)
    .values({ kind: "unlock", amountCents: w.unlockCents, points: w.total, weekStart: ws, note: "Mở khóa sau họp tuần" })
    .returning();
  return { entry, duplicate: false };
}

/** Slots whose reminder time falls in [now, now + windowMin). */
export async function dueReminders(now: Date, windowMin: number) {
  const tz = await getTimeZone();
  const rows = await db()
    .select({ slot: schedules, goal: goals })
    .from(schedules)
    .innerJoin(goals, eq(goals.id, schedules.goalId))
    .where(and(eq(schedules.active, true), eq(goals.status, "active")));
  const out: typeof rows = [];
  for (const r of rows) {
    const [hh, mm] = r.slot.at.split(":").map(Number);
    // Look at today and tomorrow so reminders before midnight work.
    for (const dayOffset of [0, 1]) {
      const day = addDays(toLocalDate(now, tz), dayOffset);
      if (isoWeekday(day) !== r.slot.weekday) continue;
      if (r.slot.onDate && r.slot.onDate !== day) continue;
      if (r.goal.startsOn && day < r.goal.startsOn) continue;
      const remindAt = localDateTimeToUtc(day, hh, mm, tz).getTime() - r.slot.remindBeforeMin * 60_000;
      if (remindAt >= now.getTime() && remindAt < now.getTime() + windowMin * 60_000) out.push(r);
    }
  }
  return out;
}

/** Converts a local wall-clock time to UTC using the zone's offset at that moment. */
export function localDateTimeToUtc(day: LocalDate, hh: number, mm: number, tz: string): Date {
  const guess = new Date(`${day}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess.getTime() - (asLocal - guess.getTime()));
}

/** People who have active habits but no check-in today (local), for the one evening nudge. */
export async function peopleWithoutCheckInToday(now: Date) {
  const tz = await getTimeZone();
  const today = toLocalDate(now, tz);
  const [ppl, slots, todays] = await Promise.all([
    listPeople(),
    db()
      .select({ slot: schedules, goal: goals })
      .from(schedules)
      .innerJoin(goals, eq(goals.id, schedules.goalId))
      .where(and(eq(schedules.active, true), eq(goals.status, "active"), eq(schedules.weekday, isoWeekday(today)), or(isNull(schedules.onDate), eq(schedules.onDate, today)))),
    db()
      .select()
      .from(checkIns)
      .where(and(gte(checkIns.doneAt, new Date(`${addDays(today, -1)}T00:00:00Z`)), lt(checkIns.doneAt, new Date(`${addDays(today, 2)}T00:00:00Z`)))),
  ]);
  const doneToday = todays.filter((c) => toLocalDate(c.doneAt, tz) === today);
  return ppl
    .map((p) => {
      const planned = slots.filter((s) => !s.goal.startsOn || s.goal.startsOn <= today).filter((s) =>
        s.slot.personId !== null ? s.slot.personId === p.id : s.goal.shared || s.goal.ownerId === p.id,
      );
      const missing = planned.filter((s) => !doneToday.some((c) => c.goalId === s.goal.id && c.personId === p.id));
      return { person: p, missing: missing.map((m) => m.goal.title) };
    })
    .filter((x) => x.missing.length > 0);
}

export type ProgressWeek = WeekScore & { unlockCents: number };

export async function linkTelegram(personId: number, telegramUserId: string) {
  const [row] = await db().update(people).set({ telegramUserId }).where(eq(people.id, personId)).returning();
  if (!row) throw new Error(`Person ${personId} not found.`);
  return row;
}

export async function addPerson(name: string, telegramUserId?: string) {
  const [row] = await db().insert(people).values({ name, telegramUserId: telegramUserId ?? null }).returning();
  return row;
}

export type MilestoneInput = { id?: number; goalId: number; title: string; dueMonth?: string | null; done?: boolean; sortOrder?: number };

export async function upsertMilestone(input: MilestoneInput) {
  const values = {
    goalId: input.goalId,
    title: input.title,
    dueMonth: input.dueMonth ?? null,
    sortOrder: input.sortOrder ?? 0,
    ...(input.done === undefined ? {} : { doneAt: input.done ? new Date() : null }),
  };
  if (input.id) {
    const [row] = await db().update(milestones).set(values).where(eq(milestones.id, input.id)).returning();
    if (!row) throw new Error(`Milestone ${input.id} not found.`);
    return row;
  }
  const [row] = await db().insert(milestones).values(values).returning();
  return row;
}

export async function deleteCheckIn(id: number) {
  const [row] = await db().delete(checkIns).where(eq(checkIns.id, id)).returning();
  if (!row) throw new Error(`Check-in ${id} not found.`);
  return row;
}

export async function listCheckIns(opts: { from: LocalDate; to: LocalDate }) {
  return db()
    .select()
    .from(checkIns)
    .where(and(gte(checkIns.doneAt, new Date(`${opts.from}T00:00:00Z`)), lt(checkIns.doneAt, new Date(`${addDays(opts.to, 1)}T00:00:00Z`))))
    .orderBy(asc(checkIns.doneAt));
}

export async function upsertWish(input: { id?: number; title: string; priceCents: number; status?: "idea" | "agreed" | "bought" | "dropped"; note?: string | null }) {
  if (input.id) {
    const { id, ...values } = input;
    const [row] = await db().update(wishes).set(values).where(eq(wishes.id, id)).returning();
    if (!row) throw new Error(`Wish ${id} not found.`);
    return row;
  }
  const [row] = await db().insert(wishes).values(input).returning();
  return row;
}

/** Money taken out of the fund for a reward both partners agreed on. */
export async function recordSpend(input: { amountCents: number; note: string; wishId?: number }) {
  const [entry] = await db()
    .insert(fundLedger)
    .values({ kind: "spend", amountCents: -Math.abs(input.amountCents), note: input.note, wishId: input.wishId ?? null })
    .returning();
  if (input.wishId) await db().update(wishes).set({ status: "bought" }).where(eq(wishes.id, input.wishId));
  return entry;
}
