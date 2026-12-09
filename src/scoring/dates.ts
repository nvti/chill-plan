/**
 * Calendar helpers that work on local dates ("YYYY-MM-DD") in the household's
 * time zone. Weeks start on Monday (ISO).
 */

export type LocalDate = string; // YYYY-MM-DD

export function toLocalDate(at: Date, timeZone: string): LocalDate {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Local wall-clock reading of `at`: date, ISO weekday (1 = Monday) and minutes since local midnight. */
export function localClock(at: Date, timeZone: string): { date: LocalDate; weekday: number; minuteOfDay: number } {
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  const [h, m] = hm.split(":").map(Number);
  const date = toLocalDate(at, timeZone);
  return { date, weekday: isoWeekday(date), minuteOfDay: h * 60 + m };
}

/** `at` rounded to the nearest quarter hour, so a cron run a few seconds early or late reads the slot it was meant for. */
export function nearestQuarterHour(at: Date): Date {
  const q = 15 * 60_000;
  return new Date(Math.round(at.getTime() / q) * q);
}

/** True when `minuteOfDay` falls in the 15-minute window that starts at hh:mm. */
export function inQuarterHourWindow(minuteOfDay: number, hh: number, mm: number): boolean {
  const start = hh * 60 + mm;
  return minuteOfDay >= start && minuteOfDay < start + 15;
}

function parse(d: LocalDate): Date {
  return new Date(`${d}T00:00:00Z`);
}

function format(d: Date): LocalDate {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: LocalDate, days: number): LocalDate {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + days);
  return format(x);
}

/** ISO weekday, 1 = Monday … 7 = Sunday. */
export function isoWeekday(d: LocalDate): number {
  const w = parse(d).getUTCDay();
  return w === 0 ? 7 : w;
}

export function weekStartOf(d: LocalDate): LocalDate {
  return addDays(d, 1 - isoWeekday(d));
}

/** Monday-based week starts from `from` to `to`, inclusive. */
export function weekStartsBetween(from: LocalDate, to: LocalDate): LocalDate[] {
  const out: LocalDate[] = [];
  for (let w = weekStartOf(from); w <= weekStartOf(to); w = addDays(w, 7)) out.push(w);
  return out;
}

/** "YYYY-MM" of a local date. */
export function monthOf(d: LocalDate): string {
  return d.slice(0, 7);
}
