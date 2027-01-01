import { describe, expect, it } from "vitest";
import { isMonthlyCheckDay, monthlyStatus } from "./monthly";

const base = { today: "2027-02-15", targetPerMonth: 1, startsOn: "2027-01-18", people: [2], checkIns: [], dates: [] };

describe("monthly check", () => {
  it("runs once a month, on the Monday of the third week", () => {
    expect(["2027-01-18", "2027-02-15", "2027-03-15"].map(isMonthlyCheckDay)).toEqual([true, true, true]);
    expect(["2027-02-08", "2027-02-16", "2027-02-22"].map(isMonthlyCheckDay)).toEqual([false, false, false]);
  });

  it("is missing when neither done nor planned later this month", () => {
    expect(monthlyStatus(base).missing).toBe(1);
    // Last month's check-in, a date that passed without a check-in and next month's date don't help.
    expect(monthlyStatus({ ...base, checkIns: [{ personId: 2, day: "2027-01-30" }], dates: ["2027-02-10", "2027-03-01"] }).missing).toBe(1);
  });

  it("is fine once done or planned", () => {
    expect(monthlyStatus({ ...base, checkIns: [{ personId: 2, day: "2027-02-03" }] }).missing).toBe(0);
    expect(monthlyStatus({ ...base, dates: ["2027-02-27"] }).missing).toBe(0);
  });

  it("adds done and planned for twice a month, and needs both partners for a shared habit", () => {
    const shared = { ...base, targetPerMonth: 2, people: [1, 2], dates: ["2027-02-28"] };
    expect(monthlyStatus({ ...shared, checkIns: [{ personId: 1, day: "2027-02-14" }, { personId: 2, day: "2027-02-14" }] }).missing).toBe(0);
    expect(monthlyStatus({ ...shared, checkIns: [{ personId: 1, day: "2027-02-14" }] }).missing).toBe(1);
  });

  it("asks only a share of the first, partial month", () => {
    expect(monthlyStatus({ ...base, today: "2027-01-18", targetPerMonth: 2, dates: ["2027-01-31"] })).toMatchObject({ target: 1, missing: 0 });
  });
});
