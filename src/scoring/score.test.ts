import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { maxMonthPoints, type ScoringCheckIn, type ScoringGoal, scoreWeeks, suggestFundRate, unlocksByWeek } from "./score";

const TZ = "Europe/Berlin";
const A = 1;
const B = 2;
// 2027-01-04 is a Monday.
const W1 = "2027-01-04";
const week = (n: number) => addDays(W1, 7 * (n - 1));

function habit(over: Partial<ScoringGoal> & { id: number }): ScoringGoal {
  return {
    title: `goal ${over.id}`,
    type: "habit",
    status: "active",
    ownerId: A,
    sponsorId: null,
    shared: false,
    minPerWeek: 2,
    targetPerWeek: 4,
    startsOn: W1,
    ...over,
  };
}

/** n check-ins for goal/person in week w, at 07:00 local on consecutive days. */
function checkIns(goalId: number, personId: number, w: number, n: number, level: "min" | "target" = "min"): ScoringCheckIn[] {
  return Array.from({ length: n }, (_, i) => ({
    goalId,
    personId,
    level,
    doneAt: new Date(`${addDays(week(w), i)}T06:00:00Z`),
  }));
}

function score(goals: ScoringGoal[], cis: ScoringCheckIn[], toWeek: number, exemptions: { personId: number; weekStart: string }[] = []) {
  return scoreWeeks({ people: [A, B], goals, checkIns: cis, exemptions, timeZone: TZ, from: W1, to: week(toWeek) });
}

describe("scoreWeeks", () => {
  it("gives 1 point for the minimum and 2 for the target", () => {
    const goals = [habit({ id: 1 }), habit({ id: 2 })];
    const [w] = score(goals, [...checkIns(1, A, 1, 2), ...checkIns(2, A, 1, 4, "target")], 1);
    expect(w.habits.map((h) => [h.goalId, h.level, h.points])).toEqual([
      [1, "min", 1],
      [2, "target", 2],
    ]);
  });

  it("counts a Sunday-night check-in in the local week, not the UTC one", () => {
    const goals = [habit({ id: 1, minPerWeek: 1 })];
    // Sunday 2027-01-10 23:30 in Berlin is 22:30 UTC, still week 1.
    const ci: ScoringCheckIn = { goalId: 1, personId: A, level: "min", doneAt: new Date("2027-01-10T22:30:00Z") };
    expect(score(goals, [ci], 1)[0].habits[0].level).toBe("min");
  });

  it("adds the team bonus only when both people met every minimum", () => {
    const goals = [habit({ id: 1, ownerId: A }), habit({ id: 2, ownerId: B })];
    const both = score(goals, [...checkIns(1, A, 1, 2), ...checkIns(2, B, 1, 2)], 1)[0];
    expect(both.teamBonus).toBe(2);
    expect(both.total).toBe(4);
    const one = score(goals, checkIns(1, A, 1, 2), 1)[0];
    expect(one.teamBonus).toBe(0);
  });

  it("tracks a shared goal for each person", () => {
    const goals = [habit({ id: 1, shared: true, ownerId: null, minPerWeek: 1 })];
    const [w] = score(goals, [...checkIns(1, A, 1, 1), ...checkIns(1, B, 1, 1)], 1);
    expect(w.habits).toHaveLength(2);
    expect(w.teamBonus).toBe(2);
  });

  it("gives the sponsor of a gifted goal the same points", () => {
    const goals = [habit({ id: 1, ownerId: A, sponsorId: B })];
    const [w] = score(goals, checkIns(1, A, 1, 4, "target"), 1);
    expect(w.habits[0].points).toBe(2);
    expect(w.habits[0].sponsorPoints).toBe(2);
  });

  it("adds +5 on every 4th successful week in a row", () => {
    const goals = [habit({ id: 1 })];
    const cis = [1, 2, 3, 4, 5].flatMap((w) => checkIns(1, A, w, 2));
    const weeks = score(goals, cis, 5);
    expect(weeks.map((w) => w.habits[0].streakBonus)).toEqual([0, 0, 0, 5, 0]);
  });

  it("an exempt week neither fails nor breaks the streak, and counts for the team", () => {
    const goals = [habit({ id: 1, ownerId: A }), habit({ id: 2, ownerId: B, minPerWeek: 1 })];
    const cis = [
      ...[1, 2, 4, 5].flatMap((w) => checkIns(1, A, w, 2)),
      ...[1, 2, 3, 4, 5].flatMap((w) => checkIns(2, B, w, 1)),
    ];
    const weeks = score(goals, cis, 5, [{ personId: A, weekStart: week(3) }]);
    const a = weeks.map((w) => w.habits.find((h) => h.personId === A)!);
    expect(a[2].level).toBe("exempt");
    expect(a[2].points).toBe(0);
    expect(weeks[2].teamBonus).toBe(2);
    // Streak counts weeks 1, 2, 4, 5 → the 4th success is week 5.
    expect(a.map((h) => h.streakBonus)).toEqual([0, 0, 0, 0, 5]);
  });

  it("halves the minimum in the restart week after 3+ empty weeks", () => {
    const goals = [habit({ id: 1, minPerWeek: 3 })];
    const cis = [...checkIns(1, A, 1, 3), ...checkIns(1, A, 5, 2)];
    const weeks = score(goals, cis, 6);
    expect(weeks[4]).toMatchObject({ weekStart: week(5) });
    expect(weeks[4].habits[0]).toMatchObject({ restart: true, minNeeded: 2, level: "min" });
    // Back to the normal minimum the week after.
    expect(weeks[5].habits[0]).toMatchObject({ restart: false, minNeeded: 3 });
  });

  it("skips habits before they start and paused habits", () => {
    const goals = [habit({ id: 1, startsOn: week(2) }), habit({ id: 2, status: "paused" })];
    const weeks = score(goals, [], 2);
    expect(weeks[0].habits).toHaveLength(0);
    expect(weeks[1].habits.map((h) => h.goalId)).toEqual([1]);
  });
});

describe("monthly habits", () => {
  const monthly = (over: Partial<ScoringGoal> & { id: number }) => habit({ minPerWeek: null, targetPerWeek: null, targetPerMonth: 1, ...over });
  const on = (goalId: number, personId: number, day: string): ScoringCheckIn => ({ goalId, personId, level: "min", doneAt: new Date(`${day}T10:00:00Z`) });

  it("gives points per time done, up to the month's count, and starts over next month", () => {
    const goals = [monthly({ id: 1, targetPerMonth: 2 })];
    const cis = ["2027-01-05", "2027-01-12", "2027-01-19", "2027-02-02"].map((d) => on(1, A, d));
    const weeks = score(goals, cis, 5);
    expect(weeks.map((w) => w.total)).toEqual([4, 4, 0, 0, 4]);
    expect(weeks[2].monthly[0]).toMatchObject({ month: "2027-01", doneInMonth: 3, targetPerMonth: 2 });
  });

  it("credits the calendar month in a week that spans two months", () => {
    // 2027-03-30 and 2027-04-01 are in the same week.
    const weeks = score([monthly({ id: 1 })], [on(1, A, "2027-03-30"), on(1, A, "2027-04-01")], 13);
    expect(weeks[12].monthly.map((m) => [m.month, m.points])).toEqual([["2027-03", 4], ["2027-04", 4]]);
  });

  it("leaves the team bonus alone and gives the sponsor the same points", () => {
    const goals = [habit({ id: 1 }), habit({ id: 2, ownerId: B }), monthly({ id: 3, ownerId: B, sponsorId: A })];
    const base = [...checkIns(1, A, 1, 2), ...checkIns(2, B, 1, 2)];
    expect(score(goals, base, 1)[0]).toMatchObject({ teamBonus: 2, total: 4 });
    expect(score(goals, [...base, on(3, B, "2027-01-06")], 1)[0].total).toBe(12);
  });

  it("reaches 101 points when the whole 2027 plan is done in a four-week month", () => {
    const goals = [
      habit({ id: 1, ownerId: A, minPerWeek: 2, targetPerWeek: 4 }),
      habit({ id: 2, ownerId: B, minPerWeek: 1, targetPerWeek: 3 }),
      habit({ id: 3, ownerId: B, minPerWeek: 3, targetPerWeek: 5 }),
      habit({ id: 4, ownerId: null, shared: true, minPerWeek: 1, targetPerWeek: 2 }),
      monthly({ id: 5, ownerId: null, shared: true, targetPerMonth: 2 }),
      monthly({ id: 6, ownerId: A }),
      monthly({ id: 7, ownerId: B, sponsorId: A }),
    ];
    const weekly = [1, 2, 3, 4].flatMap((w) => [
      ...checkIns(1, A, w, 4, "target"),
      ...checkIns(2, B, w, 3, "target"),
      ...checkIns(3, B, w, 5, "target"),
      ...checkIns(4, A, w, 2, "target"),
      ...checkIns(4, B, w, 2, "target"),
    ]);
    const once = [on(5, A, "2027-01-09"), on(5, B, "2027-01-09"), on(5, A, "2027-01-23"), on(5, B, "2027-01-23"), on(6, A, "2027-01-15"), on(7, B, "2027-01-16")];
    expect(score(goals, [...weekly, ...once], 4).reduce((s, w) => s + w.total, 0)).toBe(101);
    // The suggestion counts the same points, and never changes the rate itself.
    expect(maxMonthPoints(goals, [A, B])).toBe(101);
    expect(suggestFundRate(101, { monthlyBudgetCents: 150_00, centsPerPoint: 1_50 })).toEqual({
      maxPointsPerMonth: 101,
      currentCentsPerPoint: 1_50,
      currentMaxCents: 150_00,
      suggestedCentsPerPoint: 1_49,
    });
  });
});

describe("unlocksByWeek", () => {
  it("converts points at the fixed rate and caps each month at the budget", () => {
    const fund = { monthlyBudgetCents: 100_00, centsPerPoint: 2_00 };
    const res = unlocksByWeek(
      [
        { weekStart: "2027-01-04", total: 25 },
        { weekStart: "2027-01-11", total: 30 },
        { weekStart: "2027-01-25", total: 12 }, // Sunday is 2027-01-31: still January.
        { weekStart: "2027-02-01", total: 12 },
      ],
      fund,
    );
    expect(res.map((r) => r.cents)).toEqual([50_00, 50_00, 0, 24_00]);
  });
});
