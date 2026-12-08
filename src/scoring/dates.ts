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
