import { describe, expect, it } from "vitest";
import { leaveBalance, type LedgerEntry, splitPaidLeave } from "@/domain/leave";

const reg = (period: string, delta: number): LedgerEntry => ({ period, bucket: "regular", delta });
const monthly = { cycle: "monthly" as const, carryForward: false };

describe("leave balance", () => {
  it("lapses each month without carry-forward", () => {
    const l = [reg("2026-01", 1), reg("2026-02", 1)];
    expect(leaveBalance(l, "2026-02", monthly).total).toBe(1);
    expect(leaveBalance(l, "2026-02", { ...monthly, carryForward: true }).total).toBe(2);
  });
  it("keeps comp-offs", () => {
    expect(leaveBalance([{ period: "2026-01", bucket: "comp_off", delta: 1 }], "2026-03", monthly).total).toBe(1);
  });
  it("counts a yearly allowance through the year only", () => {
    const l = [reg("2026-01", 12), reg("2026-05", -2)];
    expect(leaveBalance(l, "2026-06", { cycle: "yearly", carryForward: false }).total).toBe(10);
    expect(leaveBalance(l, "2027-01", { cycle: "yearly", carryForward: false }).total).toBe(0);
  });
});

describe("splitting a request", () => {
  it("pays what the balance covers and leaves the rest unpaid", () => {
    const r = splitPaidLeave({ dates: ["2026-01-20", "2026-01-21"], ledger: [reg("2026-01", 1)], policy: monthly, allowance: 1 });
    expect(r).toEqual({ paid: ["2026-01-20"], unpaid: ["2026-01-21"] });
  });
  it("uses next month's allowance for next month's days", () => {
    const r = splitPaidLeave({ dates: ["2026-01-31", "2026-02-02", "2026-02-03"], ledger: [reg("2026-01", 1)], policy: monthly, allowance: 1 });
    expect(r.paid).toEqual(["2026-01-31", "2026-02-02"]);
  });
  it("falls back to comp-offs", () => {
    const l: LedgerEntry[] = [reg("2026-01", 1), reg("2026-01", -1), { period: "2026-01", bucket: "comp_off", delta: 1 }];
    expect(splitPaidLeave({ dates: ["2026-01-20"], ledger: l, policy: monthly, allowance: 1 }).paid).toHaveLength(1);
  });
});
