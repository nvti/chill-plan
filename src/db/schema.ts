import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Data model for chill-plan. See docs/DESIGN.md.
 *
 * Rule: weekly scores are NEVER stored. They are derived from `check_ins`
 * (plus `exemptions`) by `src/scoring`, so the scoring rules can change
 * mid-year without migrating data. Only real money movements go to
 * `fund_ledger`.
 */

export const goalType = pgEnum("goal_type", ["habit", "project"]);
export const goalStatus = pgEnum("goal_status", ["active", "paused", "done", "dropped"]);
export const checkInLevel = pgEnum("check_in_level", ["min", "target"]);
export const ledgerKind = pgEnum("ledger_kind", ["unlock", "spend", "adjust"]);
export const wishStatus = pgEnum("wish_status", ["idea", "agreed", "bought", "dropped"]);

export const people = pgTable("people", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** What Đô Đô calls this person on Telegram, e.g. "Bố" or "Mẹ". Falls back to `name`. */
  nickname: text("nickname"),
  /** Telegram numeric user id, as a string (eve passes it as a string). */
  telegramUserId: text("telegram_user_id").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const goals = pgTable(
  "goals",
  {
    id: serial("id").primaryKey(),
    year: smallint("year").notNull(),
    /** 1–4 for a quarter-specific goal, null for a whole-year goal. */
    quarter: smallint("quarter"),
    type: goalType("type").notNull(),
    title: text("title").notNull(),
    /** Year level: one-sentence direction. */
    direction: text("direction"),
    /** Null for a shared goal. */
    ownerId: integer("owner_id").references(() => people.id),
    /** The partner who gifted this goal and accompanies it (người đồng hành). */
    sponsorId: integer("sponsor_id").references(() => people.id),
    shared: boolean("shared").notNull().default(false),
    /** Habit: minimum level, e.g. "2 lần/tuần × 20 phút". */
    minText: text("min_text"),
    /** Habit: target level, e.g. "4 lần/tuần". */
    targetText: text("target_text"),
    /** Habit: check-ins per week to reach the minimum. */
    minPerWeek: smallint("min_per_week"),
    /** Habit: check-ins per week (at target level) to reach the target. */
    targetPerWeek: smallint("target_per_week"),
    /** Monthly habit: times per calendar month. Used instead of the weekly counts, never with them. */
    targetPerMonth: smallint("target_per_month"),
    /** Short aliases that help guess the goal from a Telegram caption. */
    keywords: text("keywords").array().notNull().default([]),
    status: goalStatus("status").notNull().default("active"),
    startsOn: date("starts_on"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("goals_year_idx").on(t.year, t.status)],
);

/** Project goals are split into monthly steps. */
export const milestones = pgTable("milestones", {
  id: serial("id").primaryKey(),
  goalId: integer("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  /** First day of the month the step is due in. */
  dueMonth: date("due_month"),
  doneAt: timestamp("done_at", { withTimezone: true }),
  sortOrder: integer("sort_order").notNull().default(0),
});

/** Recurring slots, e.g. Tue/Thu 06:30 and Sun 08:00, and one-off dates (`onDate`). */
export const schedules = pgTable("schedules", {
  id: serial("id").primaryKey(),
  goalId: integer("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  /** Who the slot is for. Null on a shared goal means both. */
  personId: integer("person_id").references(() => people.id),
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: smallint("weekday").notNull(),
  /** Set for a one-off date (e.g. a workshop); null repeats every week. */
  onDate: date("on_date"),
  at: time("at").notNull(),
  place: text("place"),
  /** Minutes before `at` to send the reminder. */
  remindBeforeMin: smallint("remind_before_min").notNull().default(30),
  active: boolean("active").notNull().default(true),
});

export const checkIns = pgTable(
  "check_ins",
  {
    id: serial("id").primaryKey(),
    goalId: integer("goal_id")
      .notNull()
      .references(() => goals.id),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id),
    /** When the activity happened (defaults to when it was reported). */
    doneAt: timestamp("done_at", { withTimezone: true }).notNull().defaultNow(),
    level: checkInLevel("level").notNull().default("min"),
    note: text("note"),
    /** Pathname in the private Blob store (not a Telegram file_id). */
    photoPath: text("photo_path"),
    /** Telegram chat/message ids, used to make check-ins idempotent. */
    source: jsonb("source").$type<{ chatId?: string; messageId?: string }>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("check_ins_goal_done_idx").on(t.goalId, t.doneAt),
    index("check_ins_person_done_idx").on(t.personId, t.doneAt),
  ],
);

/** Monthly "skip card" (thẻ miễn): one per person per month. */
export const exemptions = pgTable(
  "exemptions",
  {
    id: serial("id").primaryKey(),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id),
    /** Monday of the exempted week (local date). */
    weekStart: date("week_start").notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("exemptions_person_week_uq").on(t.personId, t.weekStart)],
);

/** Real money moved into or out of the "Quỹ thưởng" savings pot, in cents. */
export const fundLedger = pgTable("fund_ledger", {
  id: serial("id").primaryKey(),
  kind: ledgerKind("kind").notNull(),
  amountCents: integer("amount_cents").notNull(),
  /** Monday of the week an unlock belongs to. */
  weekStart: date("week_start"),
  points: integer("points"),
  wishId: integer("wish_id").references(() => wishes.id),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const wishes = pgTable("wishes", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  priceCents: integer("price_cents").notNull(),
  status: wishStatus("status").notNull().default("idea"),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Key/value settings, e.g. reward budget. Values are JSON. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Private notes from each partner's one-to-one preparation chat with Đô Đô
 * before the yearly planning meeting. One row per person, year and topic;
 * only their author sees them on Telegram (see src/lib/prep.ts).
 */
export const prepNotes = pgTable(
  "prep_notes",
  {
    id: serial("id").primaryKey(),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id),
    /** The plan year being prepared, e.g. 2027. */
    year: smallint("year").notNull(),
    /** One of PREP_TOPICS in src/lib/prep.ts. */
    topic: text("topic").notNull(),
    /** Đô Đô's summary of the person's answers, in their own words where possible. */
    content: text("content").notNull(),
    /** True once the person agrees the topic is settled for the meeting. */
    done: boolean("done").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("prep_notes_person_year_topic_uq").on(t.personId, t.year, t.topic)],
);

export type Person = typeof people.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type Schedule = typeof schedules.$inferSelect;
export type CheckIn = typeof checkIns.$inferSelect;
export type Exemption = typeof exemptions.$inferSelect;
export type PrepNote = typeof prepNotes.$inferSelect;
