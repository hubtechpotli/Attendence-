import { describe, expect, it } from "vitest";
import { addMonths, dateRange, daysInMonth, istDate, istInstant, istSeconds, isValidDate, monthDates, weekday } from "@/domain/time";

describe("India time", () => {
  it("rolls the date at midnight in India, not UTC", () => {
    expect(istDate(new Date("2026-01-14T18:29:59Z"))).toBe("2026-01-14");
    expect(istDate(new Date("2026-01-14T18:30:00Z"))).toBe("2026-01-15");
  });
  it("round-trips an instant", () => {
    const at = istInstant("2026-01-15", "12:00");
    expect(at.toISOString()).toBe("2026-01-15T06:30:00.000Z");
    expect(istSeconds(at)).toBe(12 * 3600);
    expect(istDate(istInstant("2026-01-15", "00:00"))).toBe("2026-01-15");
  });
  it("knows month lengths including leap years", () => {
    expect([daysInMonth("2026-02"), daysInMonth("2028-02"), daysInMonth("2026-04"), daysInMonth("2026-12")]).toEqual([28, 29, 30, 31]);
    expect(monthDates("2028-02").at(-1)).toBe("2028-02-29");
  });
  it("crosses years", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(dateRange("2026-12-30", "2027-01-02")).toHaveLength(4);
  });
  it("finds Sundays and rejects impossible dates", () => {
    expect(weekday("2026-01-18")).toBe(0);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-02-28")).toBe(true);
  });
});
