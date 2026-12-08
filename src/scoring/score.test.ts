import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { type ScoringCheckIn, type ScoringGoal, scoreWeeks, unlocksByWeek } from "./score";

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

describe("unlocksByWeek", () => {
  it("converts points at budget/48 and caps each month at the budget", () => {
    const fund = { monthlyBudgetCents: 100_00, pointsForFullBudget: 48 };
    const res = unlocksByWeek(
      [
        { weekStart: "2027-01-04", total: 24 },
        { weekStart: "2027-01-11", total: 30 },
        { weekStart: "2027-01-25", total: 12 }, // Sunday is 2027-01-31: still January.
        { weekStart: "2027-02-01", total: 12 },
      ],
      fund,
    );
    expect(res.map((r) => r.cents)).toEqual([50_00, 50_00, 0, 25_00]);
  });
});
