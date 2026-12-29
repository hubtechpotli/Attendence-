import type { ViewStatus } from "./attendance";
import type { Settings } from "./settings";
import { type DateStr, daysInMonth, type MonthStr } from "./time";

export type AdjustmentKind = "bonus" | "incentive" | "advance" | "deduction";
export interface PayrollDay {
  date: DateStr;
  status: ViewStatus;
  /** Report missing and the company counts that as a half day. */
  reportPenalty?: boolean;
}
export interface SalaryRevision {
  effectiveFrom: DateStr;
  monthlyPaise: number;
}
export interface PayrollInput {
  month: MonthStr;
  days: PayrollDay[];
  salaries: SalaryRevision[];
  adjustments: { kind: AdjustmentKind; amountPaise: number; note?: string }[];
  settings: Pick<Settings, "perDayBasis" | "latePenaltyEnabled" | "latePenaltyEvery" | "latePenaltyDays" | "extraDayRate" | "extraDayReward">;
}
export interface PayrollResult {
  month: MonthStr;
  daysInMonth: number;
  basisDays: number;
  monthlyPaise: number;
  perDayPaise: number;
  counts: {
    present: number;
    late: number;
    halfDays: number;
    absent: number;
    paidLeave: number;
    unpaidLeave: number;
    holidays: number;
    weekOffs: number;
    extraDays: number;
    pending: number;
    notEmployed: number;
  };
  payableDays: number;
  deductionDays: number;
  latePenaltyDays: number;
  grossPaise: number;
  latePenaltyPaise: number;
  extraDayPaise: number;
  bonusPaise: number;
  advancePaise: number;
  otherDeductionPaise: number;
  netPaise: number;
  complete: boolean;
}

/** The salary in force on a date. */
export function salaryOn(date: DateStr, salaries: SalaryRevision[]): number {
  let best: SalaryRevision | null = null;
  for (const s of salaries) if (s.effectiveFrom <= date && (!best || s.effectiveFrom > best.effectiveFrom)) best = s;
  return best?.monthlyPaise ?? 0;
}

/**
 * One month of pay for one person.
 *
 * Calendar basis:  gross = per_day x payable_days, per_day = salary / days in the month.
 * Fixed 26 or 30:  gross = salary (pro-rated for days employed) - per_day x deduction_days,
 *                  because 26 paid days cannot be reached by counting 30 calendar days.
 *
 * An extra day is a week off or holiday that is already paid, so it stays in payable days
 * and the work done on it is added separately as extra-day pay.
 * Each day uses the salary in force on that day, so a mid-month raise splits the month.
 */
export function calculatePayroll(input: PayrollInput): PayrollResult {
  const { month, settings } = input;
  const dim = daysInMonth(month);
  const basisDays = settings.perDayBasis === "calendar" ? dim : settings.perDayBasis === "fixed26" ? 26 : 30;
  const c: PayrollResult["counts"] = { present: 0, late: 0, halfDays: 0, absent: 0, paidLeave: 0, unpaidLeave: 0, holidays: 0, weekOffs: 0, extraDays: 0, pending: 0, notEmployed: 0 };

  let payableDays = 0;
  let deductionDays = 0;
  let gross = 0; // fractional paise until the end
  let extra = 0;
  let lastSalary = 0;

  for (const day of input.days) {
    let payable = 0;
    let deducted = 0;
    let status = day.status;
    if (day.reportPenalty && (status === "present" || status === "late")) status = "half_day";
    switch (status) {
      case "present": c.present++; payable = 1; break;
      case "late": c.late++; payable = 1; break;
      case "half_day": c.halfDays++; payable = 0.5; deducted = 0.5; break;
      case "paid_leave": c.paidLeave++; payable = 1; break;
      case "holiday": c.holidays++; payable = 1; break;
      case "week_off": c.weekOffs++; payable = 1; break;
      case "extra_day": c.extraDays++; payable = 1; break;
      case "absent": c.absent++; deducted = 1; break;
      case "unpaid_leave": c.unpaidLeave++; deducted = 1; break;
      case "none": c.notEmployed++; continue;
      default: c.pending++; continue;
    }
    payableDays += payable;
    deductionDays += deducted;
    const salary = salaryOn(day.date, input.salaries);
    lastSalary = salary;
    gross += settings.perDayBasis === "calendar" ? (salary * payable) / dim : salary / dim - (salary * deducted) / basisDays;
    if (status === "extra_day" && settings.extraDayReward === "pay") extra += (salary / basisDays) * settings.extraDayRate;
  }

  const monthlyPaise = lastSalary || salaryOn(`${month}-${dim}`, input.salaries);
  const latePenaltyDays = settings.latePenaltyEnabled ? Math.floor(c.late / settings.latePenaltyEvery) * settings.latePenaltyDays : 0;
  const grossPaise = Math.max(0, Math.round(gross));
  const latePenaltyPaise = Math.min(grossPaise, Math.round((monthlyPaise / basisDays) * latePenaltyDays));
  const extraDayPaise = Math.round(extra);
  const sum = (...kinds: AdjustmentKind[]) => input.adjustments.filter((a) => kinds.includes(a.kind)).reduce((t, a) => t + a.amountPaise, 0);
  const bonusPaise = sum("bonus", "incentive");
  const advancePaise = sum("advance");
  const otherDeductionPaise = sum("deduction");

  return {
    month,
    daysInMonth: dim,
    basisDays,
    monthlyPaise,
    perDayPaise: Math.round(monthlyPaise / basisDays),
    counts: c,
    payableDays,
    deductionDays,
    latePenaltyDays,
    grossPaise,
    latePenaltyPaise,
    extraDayPaise,
    bonusPaise,
    advancePaise,
    otherDeductionPaise,
    netPaise: grossPaise - latePenaltyPaise + extraDayPaise + bonusPaise - advancePaise - otherDeductionPaise,
    complete: c.pending === 0,
  };
}
