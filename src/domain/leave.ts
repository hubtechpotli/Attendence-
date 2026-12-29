import { type DateStr, type MonthStr, monthOf } from "./time";

export type LeaveKind = "paid" | "unpaid" | "half_day";
export interface LedgerEntry {
  period: MonthStr;
  bucket: "regular" | "comp_off";
  delta: number;
}
export interface LeavePolicy {
  cycle: "monthly" | "yearly";
  carryForward: boolean;
}

/** The month an allowance belongs to: itself, or January for a yearly cycle. */
export function creditPeriod(month: MonthStr, cycle: LeavePolicy["cycle"]): MonthStr {
  return cycle === "yearly" ? `${month.slice(0, 4)}-01` : month;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Balance usable in `month`. Without carry-forward only the current cycle counts,
 * so unused leave lapses on its own. Comp-offs were earned by working, so they never lapse.
 */
export function leaveBalance(ledger: LedgerEntry[], month: MonthStr, policy: LeavePolicy) {
  let regular = 0;
  let compOff = 0;
  for (const e of ledger) {
    if (e.period > month) continue;
    if (e.bucket === "comp_off") compOff += e.delta;
    else if (policy.carryForward) regular += e.delta;
    else if (policy.cycle === "yearly" ? e.period.slice(0, 4) === month.slice(0, 4) : e.period === month) regular += e.delta;
  }
  return { regular: round2(regular), compOff: round2(compOff), total: round2(regular + compOff) };
}

/**
 * Splits requested working days into paid and unpaid. Months whose credit has not been
 * posted yet are given the allowance they will receive.
 */
export function splitPaidLeave(input: { dates: DateStr[]; ledger: LedgerEntry[]; policy: LeavePolicy; allowance: number }): { paid: DateStr[]; unpaid: DateStr[] } {
  const ledger = [...input.ledger];
  const paid: DateStr[] = [];
  const unpaid: DateStr[] = [];
  const credited = new Set(ledger.filter((e) => e.bucket === "regular" && e.delta > 0).map((e) => e.period));
  for (const date of [...input.dates].sort()) {
    const month = monthOf(date);
    const period = creditPeriod(month, input.policy.cycle);
    if (!credited.has(period)) {
      credited.add(period);
      ledger.push({ period, bucket: "regular", delta: input.allowance });
    }
    const bal = leaveBalance(ledger, month, input.policy);
    if (bal.total >= 1) {
      ledger.push({ period: month, bucket: bal.regular >= 1 ? "regular" : "comp_off", delta: -1 });
      paid.push(date);
    } else unpaid.push(date);
  }
  return { paid, unpaid };
}
