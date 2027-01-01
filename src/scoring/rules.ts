/**
 * Scoring rules from docs/DESIGN.md ("Hũ điểm chung"). They live in one object
 * so they can change mid-year: scores are always recomputed from check-ins.
 */
export interface ScoringRules {
  /** Points for a habit that reached its minimum this week. */
  minPoints: number;
  /** Points for a habit that reached its target this week. */
  targetPoints: number;
  /** Points for each time a monthly habit is done, up to its times per month. */
  monthlyPoints: number;
  /** Bonus when every person reached the minimum of every habit this week. */
  teamBonus: number;
  /** Bonus each time a habit's run of successful weeks reaches a multiple of this. */
  streakWeeks: number;
  streakBonus: number;
  /** The sponsor of a gifted goal earns the same points again for the jar. */
  sponsorEarnsToo: boolean;
  /** A gap of at least this many empty weeks makes the next week a restart week. */
  restartAfterEmptyWeeks: number;
  /** In a restart week the minimum is multiplied by this (rounded up). */
  restartMinFactor: number;
  /** Skip cards per person per calendar month. */
  exemptionsPerMonth: number;
}

export const DEFAULT_RULES: ScoringRules = {
  minPoints: 1,
  targetPoints: 2,
  monthlyPoints: 4,
  teamBonus: 2,
  streakWeeks: 4,
  streakBonus: 5,
  sponsorEarnsToo: true,
  // "Gián đoạn > 2 tuần" → 3 or more empty weeks.
  restartAfterEmptyWeeks: 3,
  restartMinFactor: 0.5,
  exemptionsPerMonth: 1,
};

export interface FundRules {
  /** What a fully done month should be worth, in cents. Only used to suggest a rate; it does not limit unlocks. */
  monthlyBudgetCents: number;
  /** Money one point unlocks, in cents. Fixed until someone changes it; see suggestFundRate. */
  centsPerPoint: number;
}

export const DEFAULT_FUND_RULES: FundRules = {
  monthlyBudgetCents: 150_00,
  centsPerPoint: 1_50,
};
