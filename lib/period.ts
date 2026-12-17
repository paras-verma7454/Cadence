const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function isPeriodFormat(value: string): boolean {
  return PERIOD_RE.test(value);
}

/** Time zone used to decide the current review month; UTC when unset. */
export function appTimeZone(): string {
  return process.env.APP_TIME_ZONE || "UTC";
}

/** Calendar year and month of an instant in an IANA time zone. */
function yearMonthIn(
  now: Date,
  timeZone: string,
): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month") };
}

/**
 * The month a manager would naturally be reviewing right now, in
 * APP_TIME_ZONE (UTC when unset) - so a review month rolls over at local
 * midnight, not at 05:30 IST.
 */
export function currentPeriod(now: Date = new Date()): string {
  const { year, month } = yearMonthIn(now, appTimeZone());
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** The latest month that has fully finished (the default "latest" data point). */
export function lastCompletedPeriod(now: Date = new Date()): string {
  return addMonths(currentPeriod(now), -1);
}

export function periodToIndex(period: string): number {
  if (!isPeriodFormat(period)) {
    throw new Error(`Invalid period: ${period}`);
  }
  const [year, month] = period.split("-").map(Number);
  return year * 12 + (month - 1);
}

export function indexToPeriod(index: number): string {
  const year = Math.floor(index / 12);
  const month = index % 12;
  return `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}`;
}

export function addMonths(period: string, delta: number): string {
  return indexToPeriod(periodToIndex(period) + delta);
}

/** Number of months between two periods (0 if the same month). */
export function monthDistance(from: string, to: string): number {
  return periodToIndex(to) - periodToIndex(from);
}

export function isFuturePeriod(period: string, now: Date = new Date()): boolean {
  return periodToIndex(period) > periodToIndex(currentPeriod(now));
}

export function monthLabel(period: string): string {
  if (!isPeriodFormat(period)) return period;
  const [year, month] = period.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function monthShortLabel(period: string): string {
  if (!isPeriodFormat(period)) return period;
  const [, month] = period.split("-").map(Number);
  return MONTH_NAMES[month - 1];
}
