import { describe, expect, it } from "vitest";
import { checkInWindow, classifyCheckIn, dayKind, isOutsideOffice, resolveDay, streak } from "@/domain/attendance";
import { DEFAULT_SETTINGS as S, validateTimings } from "@/domain/settings";

const at = (hms: string, date = "2026-01-15") => new Date(`${date}T${hms}+05:30`);
const emp = { joiningDate: "2026-01-10", lastWorkingDate: null };

describe("check-in window", () => {
  it("opens at 07:00 and closes at 12:00:00 exactly", () => {
    expect(checkInWindow(at("06:59:59"), S)).toBe("before");
    expect(checkInWindow(at("07:00:00"), S)).toBe("open");
    expect(checkInWindow(at("11:59:59"), S)).toBe("open");
    expect(checkInWindow(at("12:00:00"), S)).toBe("closed");
  });
});

describe("check-in status", () => {
  it("treats the limit minute as inside", () => {
    expect(classifyCheckIn(at("10:15:59"), "working", S)).toEqual({ status: "present", isLate: false });
    expect(classifyCheckIn(at("10:16:00"), "working", S)).toEqual({ status: "late", isLate: true });
    expect(classifyCheckIn(at("11:00:59"), "working", S).status).toBe("late");
  });
  it("is a half day and late together after 11:00", () => {
    expect(classifyCheckIn(at("11:01:00"), "working", S)).toEqual({ status: "half_day", isLate: true });
  });
  it("is an extra day on a holiday or week off, never late", () => {
    expect(classifyCheckIn(at("11:30:00"), "holiday", S)).toEqual({ status: "extra_day", isLate: false });
  });
});

describe("day kind", () => {
  const hol = [{ date: "2026-01-18", teamId: null }, { date: "2026-01-20", teamId: "t1" }];
  it("prefers holiday when it falls on a Sunday", () => expect(dayKind("2026-01-18", S, hol, null)).toBe("holiday"));
  it("limits team holidays to the team", () => {
    expect(dayKind("2026-01-20", S, hol, "t1")).toBe("holiday");
    expect(dayKind("2026-01-20", S, hol, "t2")).toBe("working");
  });
  it("knows Sundays", () => expect(dayKind("2026-01-25", S, hol, null)).toBe("week_off"));
});

describe("resolveDay", () => {
  const base = { now: at("09:00:00"), kind: "working" as const, record: null, employment: emp };
  it("covers every unrecorded case", () => {
    expect(resolveDay({ ...base, date: "2026-01-09" })).toBe("none");
    expect(resolveDay({ ...base, date: "2026-01-14" })).toBe("absent");
    expect(resolveDay({ ...base, date: "2026-01-15" })).toBe("pending");
    expect(resolveDay({ ...base, date: "2026-01-16" })).toBe("upcoming");
    expect(resolveDay({ ...base, date: "2026-01-18", kind: "week_off" })).toBe("week_off");
  });
  it("lets a stored record win", () => expect(resolveDay({ ...base, date: "2026-01-14", record: "paid_leave" })).toBe("paid_leave"));
  it("ignores days after the last working day", () =>
    expect(resolveDay({ ...base, date: "2026-01-14", employment: { joiningDate: null, lastWorkingDate: "2026-01-13" } })).toBe("none"));
});

describe("office radius", () => {
  const s = { ...S, officeLat: 28.6139, officeLng: 77.209, officeRadiusM: 200 };
  it("flags only when clearly outside", () => {
    expect(isOutsideOffice({ lat: 28.614, lng: 77.2091 }, s)).toBe(false);
    expect(isOutsideOffice({ lat: 28.63, lng: 77.22 }, s)).toBe(true);
    expect(isOutsideOffice({ lat: 28.6165, lng: 77.209, accuracy: 150 }, s)).toBe(false);
  });
  it("says nothing without an office or a location", () => {
    expect(isOutsideOffice(null, s)).toBeNull();
    expect(isOutsideOffice({ lat: 1, lng: 1 }, S)).toBeNull();
  });
});

describe("streak", () => {
  it("skips week offs and stops at the first miss", () =>
    expect(streak(["late", "present", "week_off", "present", "pending"], (x) => x === "present")).toBe(2));
});

describe("timings", () => {
  it("accepts the defaults and rejects nonsense", () => {
    expect(validateTimings(S)).toBeNull();
    expect(validateTimings({ ...S, checkInClose: "09:00" })).toMatch(/half-day/);
  });
});
