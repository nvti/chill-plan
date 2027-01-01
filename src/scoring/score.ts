import { addDays, type LocalDate, monthOf, toLocalDate, weekStartOf, weekStartsBetween } from "./dates";
import { DEFAULT_FUND_RULES, DEFAULT_RULES, type FundRules, type ScoringRules } from "./rules";

/**
 * Pure weekly scoring. Nothing here touches the database: callers load goals,
 * check-ins and exemptions, and this module derives every week's score.
 */

export interface ScoringGoal {
  id: number;
  title: string;
  type: "habit" | "project";
  status: "active" | "paused" | "done" | "dropped";
  ownerId: number | null;
  sponsorId: number | null;
  shared: boolean;
  minPerWeek: number | null;
  targetPerWeek: number | null;
  /** Set for a monthly habit (e.g. one workshop a month); the weekly counts are then null. */
  targetPerMonth?: number | null;
  /** Local date the goal starts counting from. */
  startsOn: LocalDate;
}

export interface ScoringCheckIn {
  goalId: number;
  personId: number;
  doneAt: Date;
  level: "min" | "target";
}

export interface ScoringExemption {
  personId: number;
  weekStart: LocalDate;
}

export type HabitLevel = "none" | "min" | "target" | "exempt";

export interface HabitWeek {
  goalId: number;
  personId: number;
  count: number;
  targetCount: number;
  /** Check-ins needed for the minimum this week (halved in a restart week). */
  minNeeded: number;
  targetNeeded: number;
  restart: boolean;
  level: HabitLevel;
  points: number;
  /** Consecutive successful weeks including this one (exempt weeks are skipped). */
  streak: number;
  streakBonus: number;
  /** Extra points for the sponsor of a gifted goal. */
  sponsorPoints: number;
}

/**
 * A monthly habit in one week. Each check-in earns points in the week it was
 * done, until the calendar month's count is reached. Monthly habits never
 * affect the team bonus or streaks: a week without one is not a miss.
 */
export interface MonthlyWeek {
  goalId: number;
  personId: number;
  /** "YYYY-MM" the check-ins count for. */
  month: string;
  /** Check-ins this week in that month. */
  count: number;
  /** Check-ins in the month up to the end of this week. */
  doneInMonth: number;
  targetPerMonth: number;
  points: number;
  /** Extra points for the sponsor of a gifted goal. */
  sponsorPoints: number;
}

export interface WeekScore {
  weekStart: LocalDate;
  habits: HabitWeek[];
  monthly: MonthlyWeek[];
  teamBonus: number;
  total: number;
}

export interface ScoreInput {
  people: number[];
  goals: ScoringGoal[];
  checkIns: ScoringCheckIn[];
  exemptions: ScoringExemption[];
  timeZone: string;
  /** Score weeks from the week of `from` through the week of `to`. */
  from: LocalDate;
  to: LocalDate;
  rules?: ScoringRules;
}

/** Who must do a habit: its owner, or everyone for a shared goal. */
export function trackedPeople(goal: ScoringGoal, people: number[]): number[] {
  if (goal.shared || goal.ownerId === null) return people;
  return [goal.ownerId];
}

function isScoredHabit(g: ScoringGoal): boolean {
  return g.type === "habit" && g.status !== "dropped" && (g.minPerWeek ?? 0) > 0;
}

function isMonthlyHabit(g: ScoringGoal): boolean {
  return g.type === "habit" && g.status === "active" && (g.targetPerMonth ?? 0) > 0;
}

export function scoreWeeks(input: ScoreInput): WeekScore[] {
  const rules = input.rules ?? DEFAULT_RULES;
  const monthlyHabits = input.goals.filter(isMonthlyHabit);
  const habits = input.goals.filter((g) => isScoredHabit(g) && !(g.targetPerMonth ?? 0));

  // Bucket check-ins by goal/person/week.
  const buckets = new Map<string, { count: number; target: number }>();
  const key = (g: number, p: number, w: LocalDate) => `${g}:${p}:${w}`;
  for (const c of input.checkIns) {
    const w = weekStartOf(toLocalDate(c.doneAt, input.timeZone));
    const k = key(c.goalId, c.personId, w);
    const b = buckets.get(k) ?? { count: 0, target: 0 };
    b.count += 1;
    if (c.level === "target") b.target += 1;
    buckets.set(k, b);
  }
  // Monthly habits: check-ins per goal/person/week, split by calendar month.
  const monthBuckets = new Map<string, Map<string, number>>();
  for (const c of input.checkIns) {
    const day = toLocalDate(c.doneAt, input.timeZone);
    const k = key(c.goalId, c.personId, weekStartOf(day));
    const byMonth = monthBuckets.get(k) ?? new Map<string, number>();
    byMonth.set(monthOf(day), (byMonth.get(monthOf(day)) ?? 0) + 1);
    monthBuckets.set(k, byMonth);
  }
  const exempt = new Set(input.exemptions.map((e) => `${e.personId}:${weekStartOf(e.weekStart)}`));

  // Walk from the earliest goal start so streaks and restarts see history.
  const earliest = [...habits, ...monthlyHabits].reduce<LocalDate>((m, g) => (g.startsOn < m ? g.startsOn : m), input.from);
  const weeks = weekStartsBetween(earliest, input.to);
  const firstReported = weekStartOf(input.from);

  const state = new Map<string, { streak: number; emptyRun: number }>();
  const monthDone = new Map<string, number>();
  const out: WeekScore[] = [];

  for (const week of weeks) {
    const rows: HabitWeek[] = [];
    for (const goal of habits) {
      if (weekStartOf(goal.startsOn) > week) continue;
      if (goal.status === "done" || goal.status === "paused") {
        // Paused/done habits are not scored and don't break streaks.
        continue;
      }
      for (const personId of trackedPeople(goal, input.people)) {
        const sk = `${goal.id}:${personId}`;
        const st = state.get(sk) ?? { streak: 0, emptyRun: 0 };
        const b = buckets.get(key(goal.id, personId, week)) ?? { count: 0, target: 0 };
        const isExempt = exempt.has(`${personId}:${week}`);
        const restart = st.emptyRun >= rules.restartAfterEmptyWeeks;
        const baseMin = goal.minPerWeek ?? 0;
        const minNeeded = restart ? Math.max(1, Math.ceil(baseMin * rules.restartMinFactor)) : baseMin;
        const targetNeeded = goal.targetPerWeek ?? baseMin;

        let level: HabitLevel = "none";
        if (b.target >= targetNeeded && targetNeeded > 0) level = "target";
        else if (b.count >= minNeeded) level = "min";
        else if (isExempt) level = "exempt";

        const points = level === "target" ? rules.targetPoints : level === "min" ? rules.minPoints : 0;
        let streakBonus = 0;
        if (level === "min" || level === "target") {
          st.streak += 1;
          if (st.streak % rules.streakWeeks === 0) streakBonus = rules.streakBonus;
          st.emptyRun = 0;
        } else if (level === "none") {
          st.streak = 0;
          st.emptyRun = b.count === 0 ? st.emptyRun + 1 : 0;
        }
        // exempt: streak and empty run are left unchanged.
        state.set(sk, st);

        const sponsorPoints =
          rules.sponsorEarnsToo && goal.sponsorId !== null && goal.sponsorId !== personId
            ? points + streakBonus
            : 0;

        rows.push({
          goalId: goal.id,
          personId,
          count: b.count,
          targetCount: b.target,
          minNeeded,
          targetNeeded,
          restart,
          level,
          points,
          streak: st.streak,
          streakBonus,
          sponsorPoints,
        });
      }
    }

    const monthly: MonthlyWeek[] = [];
    for (const goal of monthlyHabits) {
      if (weekStartOf(goal.startsOn) > week) continue;
      const perMonth = goal.targetPerMonth ?? 0;
      for (const personId of trackedPeople(goal, input.people)) {
        const byMonth = monthBuckets.get(key(goal.id, personId, week));
        // Always report the week's review month; a week across two months can add the other one.
        const months = [...new Set([...(byMonth?.keys() ?? []), monthOf(addDays(week, 6))])].sort();
        for (const month of months) {
          const mk = `${goal.id}:${personId}:${month}`;
          const before = monthDone.get(mk) ?? 0;
          const count = byMonth?.get(month) ?? 0;
          const doneInMonth = before + count;
          monthDone.set(mk, doneInMonth);
          const points = (Math.min(doneInMonth, perMonth) - Math.min(before, perMonth)) * rules.monthlyPoints;
          const sponsorPoints = rules.sponsorEarnsToo && goal.sponsorId !== null && goal.sponsorId !== personId ? points : 0;
          monthly.push({ goalId: goal.id, personId, month, count, doneInMonth, targetPerMonth: perMonth, points, sponsorPoints });
        }
      }
    }

    // Team bonus: every person has at least one habit and met (or was exempt
    // from) the minimum of all of them.
    const everyoneMet =
      input.people.length > 0 &&
      input.people.every((p) => {
        const mine = rows.filter((r) => r.personId === p);
        return mine.length > 0 && mine.every((r) => r.level !== "none");
      });
    const teamBonus = everyoneMet ? rules.teamBonus : 0;
    const total =
      rows.reduce((s, r) => s + r.points + r.streakBonus + r.sponsorPoints, 0) +
      monthly.reduce((s, r) => s + r.points + r.sponsorPoints, 0) +
      teamBonus;

    if (week >= firstReported) out.push({ weekStart: week, habits: rows, monthly, teamBonus, total });
  }
  return out;
}

/** Points of a four-week month in which every active goal reaches its target, streak bonuses included. */
export function maxMonthPoints(goals: ScoringGoal[], people: number[], rules: ScoringRules = DEFAULT_RULES): number {
  const WEEKS = 4;
  const active = goals.filter((g) => g.status === "active");
  const sum = (list: ScoringGoal[], pointsOf: (g: ScoringGoal) => number) =>
    list.reduce((s, g) => {
      const each = trackedPeople(g, people).map((p) => (rules.sponsorEarnsToo && g.sponsorId !== null && g.sponsorId !== p ? 2 : 1));
      return s + pointsOf(g) * each.reduce<number>((a, b) => a + b, 0);
    }, 0);
  const monthly = active.filter(isMonthlyHabit);
  const weekly = active.filter((g) => isScoredHabit(g) && !isMonthlyHabit(g));
  const everyoneHasOne = people.length > 0 && people.every((p) => weekly.some((g) => trackedPeople(g, people).includes(p)));
  return (
    sum(weekly, () => WEEKS * rules.targetPoints + (WEEKS / rules.streakWeeks) * rules.streakBonus) +
    sum(monthly, (g) => (g.targetPerMonth ?? 0) * rules.monthlyPoints) +
    (everyoneHasOne ? WEEKS * rules.teamBonus : 0)
  );
}

/**
 * The rate at which doing everything in a four-week month unlocks exactly the
 * budget (rounded up to a cent). Advice only: nothing applies it by itself.
 */
export function suggestFundRate(maxPoints: number, fund: FundRules): { maxPointsPerMonth: number; currentCentsPerPoint: number; currentMaxCents: number; suggestedCentsPerPoint: number | null } {
  return {
    maxPointsPerMonth: maxPoints,
    currentCentsPerPoint: fund.centsPerPoint,
    currentMaxCents: Math.min(fund.monthlyBudgetCents, unlockCents(maxPoints, fund)),
    suggestedCentsPerPoint: maxPoints > 0 ? Math.ceil(fund.monthlyBudgetCents / maxPoints) : null,
  };
}

/** Euro cents a week's points unlock, before the monthly cap. */
export function unlockCents(points: number, fund: FundRules = DEFAULT_FUND_RULES): number {
  return Math.round(points * fund.centsPerPoint);
}

/**
 * Unlock per week, capped so a calendar month never unlocks more than the
 * budget. A week belongs to the month of its Sunday (the review day).
 */
export function unlocksByWeek(
  weeks: Pick<WeekScore, "weekStart" | "total">[],
  fund: FundRules = DEFAULT_FUND_RULES,
): { weekStart: LocalDate; month: string; points: number; cents: number }[] {
  const usedByMonth = new Map<string, number>();
  return weeks.map((w) => {
    const month = monthOf(addDays(w.weekStart, 6));
    const used = usedByMonth.get(month) ?? 0;
    const cents = Math.max(0, Math.min(unlockCents(w.total, fund), fund.monthlyBudgetCents - used));
    usedByMonth.set(month, used + cents);
    return { weekStart: w.weekStart, month, points: w.total, cents };
  });
}
