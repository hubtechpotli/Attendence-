import type { Settings } from "./settings";
import { type DateStr, hmToSeconds, istDate, istSeconds, weekday } from "./time";

export const DAY_STATUSES = ["present", "late", "half_day", "absent", "paid_leave", "unpaid_leave", "holiday", "week_off", "extra_day"] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];
/** What a calendar cell shows. Adds states that are never stored. */
export type ViewStatus = DayStatus | "pending" | "upcoming" | "none";
export type DayKind = "working" | "holiday" | "week_off";

export interface HolidayLike {
  date: DateStr;
  teamId: string | null;
  name?: string;
}

/** Holiday wins over week off, so a holiday on a Sunday shows (and pays) once. */
export function dayKind(date: DateStr, s: Pick<Settings, "weeklyOffs">, holidays: HolidayLike[], teamId: string | null): DayKind {
  if (holidays.some((h) => h.date === date && (h.teamId === null || h.teamId === teamId))) return "holiday";
  if (s.weeklyOffs.includes(weekday(date))) return "week_off";
  return "working";
}

export type CheckInWindow = "before" | "open" | "closed";

/** Opens at the opening second. 11:59:59 is in, 12:00:00 is out. */
export function checkInWindow(now: Date, s: Pick<Settings, "checkInOpen" | "checkInClose">): CheckInWindow {
  const t = istSeconds(now);
  if (t < hmToSeconds(s.checkInOpen)) return "before";
  return t < hmToSeconds(s.checkInClose) ? "open" : "closed";
}

/** Limits are whole minutes: with a limit of 10:15, 10:15:59 is on time and 10:16:00 is late. */
function isAfterMinute(now: Date, hm: string) {
  return istSeconds(now) >= hmToSeconds(hm) + 60;
}

export function classifyCheckIn(now: Date, kind: DayKind, s: Pick<Settings, "onTimeUntil" | "halfDayAfter">): { status: DayStatus; isLate: boolean } {
  if (kind !== "working") return { status: "extra_day", isLate: false };
  const isLate = isAfterMinute(now, s.onTimeUntil);
  if (isAfterMinute(now, s.halfDayAfter)) return { status: "half_day", isLate };
  return { status: isLate ? "late" : "present", isLate };
}

/** Someone was at work, so a daily report is expected. */
export function worked(status: DayStatus | ViewStatus): boolean {
  return status === "present" || status === "late" || status === "half_day" || status === "extra_day";
}

export interface EmploymentWindow {
  joiningDate: DateStr | null;
  lastWorkingDate: DateStr | null;
}

export function isEmployedOn(date: DateStr, w: EmploymentWindow) {
  return (!w.joiningDate || date >= w.joiningDate) && (!w.lastWorkingDate || date <= w.lastWorkingDate);
}

/** Turns a stored record (or its absence) into what the calendar and payroll should see. */
export function resolveDay(input: {
  date: DateStr;
  now: Date;
  kind: DayKind;
  record: DayStatus | null;
  employment: EmploymentWindow;
}): ViewStatus {
  const { date, now, kind, record, employment } = input;
  if (!isEmployedOn(date, employment)) return "none";
  if (record) return record;
  if (kind !== "working") return kind;
  const today = istDate(now);
  if (date > today) return "upcoming";
  return date === today ? "pending" : "absent";
}

export function distanceMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Flag only. A check-in from outside is never blocked. */
export function isOutsideOffice(point: { lat: number; lng: number; accuracy?: number | null } | null, s: Settings): boolean | null {
  if (!point || s.officeLat === null || s.officeLng === null) return null;
  return distanceMetres(point, { lat: s.officeLat, lng: s.officeLng }) - (point.accuracy ?? 0) > s.officeRadiusM;
}

/** Consecutive good days ending at the latest one. Days that ask nothing of you are skipped, not counted. */
export function streak(days: ViewStatus[], good: (s: ViewStatus, i: number) => boolean): number {
  let n = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const s = days[i];
    if (["week_off", "holiday", "paid_leave", "unpaid_leave", "upcoming", "none", "pending"].includes(s)) continue;
    if (!good(s, i)) break;
    n++;
  }
  return n;
}
