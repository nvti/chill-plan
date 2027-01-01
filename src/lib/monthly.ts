import { addDays, isoWeekday, type LocalDate, monthOf } from "../scoring/dates";

/** Monday of the third week of a month (the 15th–21st): the day monthly habits are checked. */
export function isMonthlyCheckDay(day: LocalDate): boolean {
  const d = Number(day.slice(8, 10));
  return isoWeekday(day) === 1 && d >= 15 && d <= 21;
}

export type MonthlyStatus = { target: number; done: number; planned: LocalDate[]; missing: number };

/**
 * Where a monthly habit stands: times done, dates still to come this month, and
 * how many are neither done nor in the calendar. For a shared habit the partner
 * who did it least counts. A habit that starts mid-month only owes its share.
 */
export function monthlyStatus(input: {
  today: LocalDate;
  targetPerMonth: number;
  startsOn: LocalDate | null;
  people: number[];
  /** Local days of this habit's check-ins. */
  checkIns: { personId: number; day: LocalDate }[];
  /** Dated calendar entries of this habit. */
  dates: LocalDate[];
}): MonthlyStatus {
  const month = monthOf(input.today);
  const first = `${month}-01`;
  const daysInMonth = Number(addDays(`${monthOf(addDays(first, 31))}-01`, -1).slice(8, 10));
  const start = input.startsOn && input.startsOn > first ? input.startsOn : first;
  const share = monthOf(start) === month ? (daysInMonth - Number(start.slice(8, 10)) + 1) / daysInMonth : 0;
  const target = Math.ceil(input.targetPerMonth * share);
  const inMonth = input.checkIns.filter((c) => monthOf(c.day) === month);
  const done = input.people.length ? Math.min(...input.people.map((p) => inMonth.filter((c) => c.personId === p).length)) : 0;
  const planned = [...new Set(input.dates)]
    .filter((d) => d >= input.today && monthOf(d) === month && !inMonth.some((c) => c.day === d))
    .sort();
  return { target, done, planned, missing: Math.max(0, target - done - planned.length) };
}
