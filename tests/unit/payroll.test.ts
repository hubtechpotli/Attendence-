import { describe, expect, it } from "vitest";
import type { ViewStatus } from "@/domain/attendance";
import { formatPaise } from "@/domain/money";
import { calculatePayroll, type PayrollInput, salaryOn } from "@/domain/payroll";
import { DEFAULT_SETTINGS as settings } from "@/domain/settings";
import { monthDates, weekday } from "@/domain/time";

const R = 100;
function month(m: string, over: Record<number, ViewStatus> = {}) {
  return monthDates(m).map((date, i) => ({ date, status: over[i + 1] ?? ((weekday(date) === 0 ? "week_off" : "present") as ViewStatus) }));
}
function run(m: string, over: Record<number, ViewStatus> = {}, extra: Partial<PayrollInput> = {}) {
  return calculatePayroll({ month: m, days: month(m, over), salaries: [{ effectiveFrom: "2025-01-01", monthlyPaise: 30_000 * R }], adjustments: [], settings, ...extra });
}

describe("full months pay the full salary", () => {
  it.each(["2026-02", "2028-02", "2026-04", "2026-01"])("%s", (m) => expect(run(m).netPaise).toBe(30_000 * R));
  it.each(["calendar", "fixed26", "fixed30"] as const)("on the %s basis", (perDayBasis) =>
    expect(run("2026-01", {}, { settings: { ...settings, perDayBasis } }).netPaise).toBe(30_000 * R));
});

describe("deductions", () => {
  it("takes a calendar day for an absence", () => {
    const r = run("2026-04", { 1: "absent" });
    expect(r.perDayPaise).toBe(1000 * R);
    expect([r.payableDays, r.deductionDays, r.netPaise]).toEqual([29, 1, 29_000 * R]);
  });
  it("counts a half day as half paid and half deducted", () => {
    const r = run("2026-04", { 1: "half_day" });
    expect([r.payableDays, r.deductionDays, r.netPaise]).toEqual([29.5, 0.5, 29_500 * R]);
  });
  it("pays holidays and paid leave, not unpaid leave", () => {
    expect(run("2026-04", { 1: "holiday", 2: "paid_leave", 3: "unpaid_leave" }).netPaise).toBe(29_000 * R);
  });
  it("uses a fixed day value when asked", () => {
    expect(run("2026-01", { 1: "absent" }, { settings: { ...settings, perDayBasis: "fixed30" } }).netPaise).toBe(29_000 * R);
    expect(run("2026-01", { 1: "absent" }, { settings: { ...settings, perDayBasis: "fixed26" } }).netPaise).toBe(30_000 * R - Math.round((30_000 * R) / 26));
  });
  it("charges half a day for every third late mark and none for the second", () => {
    expect(run("2026-04", { 1: "late", 2: "late" }).latePenaltyPaise).toBe(0);
    expect(run("2026-04", { 1: "late", 2: "late", 3: "late" }).latePenaltyPaise).toBe(500 * R);
    expect(run("2026-04", { 1: "late", 2: "late", 3: "late" }, { settings: { ...settings, latePenaltyEnabled: false } }).latePenaltyPaise).toBe(0);
  });
  it("does not also count a late half day as a late mark", () => {
    const r = run("2026-04", { 1: "late", 2: "late", 3: "half_day" });
    expect([r.counts.late, r.latePenaltyPaise]).toEqual([2, 0]);
  });
  it("turns a missing report into a half day only when penalised", () => {
    const days = month("2026-04");
    days[0] = { ...days[0], reportPenalty: true } as (typeof days)[0];
    expect(run("2026-04", {}, { days }).netPaise).toBe(29_500 * R);
  });
  it("never goes below zero gross for a month of absences", () => {
    const all = Object.fromEntries(Array.from({ length: 31 }, (_, i) => [i + 1, "absent" as const]));
    expect(run("2026-01", all).grossPaise).toBe(0);
    expect(run("2026-01", all, { settings: { ...settings, perDayBasis: "fixed26" } }).grossPaise).toBe(0);
  });
});

describe("people who start, leave or get a raise mid-month", () => {
  it("pro-rates a joiner on the 16th of a 30-day month", () => {
    const over = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, "none" as const]));
    const r = run("2026-04", over);
    expect([r.counts.notEmployed, r.netPaise]).toEqual([15, 15_000 * R]);
  });
  it("splits the month at a raise and leaves earlier months alone", () => {
    const salaries = [{ effectiveFrom: "2025-01-01", monthlyPaise: 30_000 * R }, { effectiveFrom: "2026-04-16", monthlyPaise: 36_000 * R }];
    expect(run("2026-04", {}, { salaries }).netPaise).toBe(33_000 * R);
    expect(run("2026-03", {}, { salaries }).netPaise).toBe(30_000 * R);
    expect(salaryOn("2026-04-15", salaries)).toBe(30_000 * R);
  });
});

describe("extras", () => {
  it("pays the week off and the work done on it", () => {
    const r = run("2026-04", { 5: "extra_day" });
    expect([r.payableDays, r.extraDayPaise, r.netPaise]).toEqual([30, 1000 * R, 31_000 * R]);
  });
  it("adds nothing when the reward is leave", () => {
    expect(run("2026-04", { 5: "extra_day" }, { settings: { ...settings, extraDayReward: "leave" } }).netPaise).toBe(30_000 * R);
  });
  it("applies every adjustment", () => {
    const r = run("2026-04", {}, {
      adjustments: [
        { kind: "bonus", amountPaise: 2000 * R },
        { kind: "incentive", amountPaise: 500 * R },
        { kind: "advance", amountPaise: 1000 * R },
        { kind: "deduction", amountPaise: 250 * R },
      ],
    });
    expect(r.netPaise).toBe(31_250 * R);
  });
  it("gives the same answer when a reopened month is calculated again", () => {
    expect(run("2026-04", { 1: "absent" })).toEqual(run("2026-04", { 1: "absent" }));
  });
  it("marks a month with days still to come as incomplete", () => {
    expect(run("2026-04", { 30: "upcoming" }).complete).toBe(false);
  });
  it("adds up every day of the month exactly once", () => {
    const r = run("2026-04", { 1: "absent", 2: "half_day", 3: "late", 4: "unpaid_leave" });
    expect(r.payableDays + r.deductionDays).toBe(30);
  });
});

it("groups rupees the Indian way", () => {
  expect(formatPaise(12_345_678 * R)).toBe("₹1,23,45,678");
  expect(formatPaise(1050)).toBe("₹10.50");
});
