/**
 * All calendar maths for the product. India has a fixed +05:30 offset with no
 * daylight saving, so plain arithmetic is exact and never depends on the host timezone.
 */
const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** Calendar date, always YYYY-MM-DD in Asia/Kolkata. */
export type DateStr = string;
/** Calendar month, always YYYY-MM. */
export type MonthStr = string;
/** Wall-clock time, HH:MM in 24-hour format. */
export type HM = string;

export function istDate(now: Date): DateStr {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Seconds since midnight in India. */
export function istSeconds(now: Date): number {
  const d = new Date(now.getTime() + IST_OFFSET_MS);
  return d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds();
}

export function hmToSeconds(hm: HM): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 3600 + m * 60;
}

export function secondsToHM(s: number): HM {
  const c = Math.max(0, Math.min(86_399, s));
  return `${String(Math.floor(c / 3600)).padStart(2, "0")}:${String(Math.floor((c % 3600) / 60)).padStart(2, "0")}`;
}

/** The instant at which it is `hm` in India on `date`. */
export function istInstant(date: DateStr, hm: HM): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) + hmToSeconds(hm) * 1000 - IST_OFFSET_MS);
}

export function addDays(date: DateStr, n: number): DateStr {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekday(date: DateStr): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function monthOf(date: DateStr): MonthStr {
  return date.slice(0, 7);
}

export function daysInMonth(month: MonthStr): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthStart(month: MonthStr): DateStr {
  return `${month}-01`;
}

export function monthEnd(month: MonthStr): DateStr {
  return `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
}

export function monthDates(month: MonthStr): DateStr[] {
  return Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

export function addMonths(month: MonthStr, n: number): MonthStr {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export function dateRange(start: DateStr, end: DateStr): DateStr[] {
  const out: DateStr[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
}

export function isValidMonth(s: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/* ---------- display ---------- */

function fmt(locale: string, opts: Intl.DateTimeFormatOptions, d: Date) {
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", opts).format(d);
}

export function formatDate(date: DateStr, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }, locale = "en") {
  return fmt(locale, { ...opts, timeZone: "UTC" }, new Date(`${date}T00:00:00Z`));
}

export function formatMonth(month: MonthStr, locale = "en") {
  return formatDate(`${month}-01`, { month: "long", year: "numeric" }, locale);
}

export function formatTime(at: Date | string | null | undefined, locale = "en") {
  if (!at) return "–";
  return fmt(locale, { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }, new Date(at)).replace(/\b(am|pm)\b/, (s) => s.toUpperCase());
}

export function formatDateTime(at: Date | string, locale = "en") {
  return fmt(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }, new Date(at));
}

export function formatHM(hm: HM) {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function formatDuration(ms: number) {
  const mins = Math.max(0, Math.floor(ms / 60_000));
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
}
