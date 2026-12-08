import { addDays, type LocalDate } from "../../src/scoring/dates";

export const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function euro(cents: number): string {
  const v = cents / 100;
  return `${v.toLocaleString("de-DE", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })} €`;
}

/** "22–28/3" or "29/3–4/4". */
export function weekRange(weekStart: LocalDate): string {
  const end = addDays(weekStart, 6);
  const [, m1, d1] = weekStart.split("-").map(Number);
  const [, m2, d2] = end.split("-").map(Number);
  return m1 === m2 ? `${d1}–${d2}/${m2}` : `${d1}/${m1}–${d2}/${m2}`;
}

/** "22/3". */
export function dayMonth(d: LocalDate): string {
  const [, m, day] = d.split("-").map(Number);
  return `${day}/${m}`;
}

/** ISO week number of a Monday. */
export function isoWeek(weekStart: LocalDate): number {
  const thursday = new Date(`${addDays(weekStart, 3)}T00:00:00Z`);
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - yearStart) / 86_400_000 / 7) + 1;
}

/** Colour per person: the first is the accent, the second mint; shared goals are ink. */
export function personColor(personIndex: number | null): string {
  if (personIndex === null) return "#1F1A17";
  return personIndex === 0 ? "#FF7A2F" : "#34D399";
}

export function currentLocalDate(tz: string): LocalDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function isLocalDate(s: string | undefined): s is LocalDate {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

export function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
