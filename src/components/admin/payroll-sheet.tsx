"use client";
import { Download, Mail, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addAdjustment, finalisePayroll, markPaid, removeAdjustment, reopenPayroll, resendPayslip } from "@/actions/payroll";
import { ActButton } from "@/components/confirm";
import { Button, buttonStyle } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Avatar, Card, Pill } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { formatPaise } from "@/domain/money";
import type { PayrollResult } from "@/domain/payroll";
import { formatDate } from "@/domain/time";
import { cn } from "@/lib/cn";
import { useAct } from "@/lib/use-act";

export interface PayRow {
  userId: string; name: string; image: string | null; team: string | null;
  result: PayrollResult;
  adjustments: { id: string | null; kind: string; amountPaise: number; note: string }[];
  slip: { id: string; paidOn: string | null; mode: string | null; emailed: boolean } | null;
}
const KIND: Record<string, string> = { bonus: "Bonus", incentive: "Incentive", advance: "Advance", deduction: "Deduction" };
const minus = (k: string) => k === "advance" || k === "deduction";

export function PayrollSheet({ month, rows, final }: { month: string; rows: PayRow[]; final: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const row = rows.find((r) => r.userId === openId);
  const unpaid = rows.filter((r) => r.slip && !r.slip.paidOn);
  const picking = final && unpaid.length > 0;
  const num = "tnum px-3 text-right whitespace-nowrap";
  return (
    <>
      <Card className="overflow-hidden p-2 sm:p-3">
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full">
            <thead><tr className="text-[13px] text-muted">{picking && <th className="w-10" />}<th scope="col" className="px-3 py-3 text-left font-medium">Name</th>{["Salary", "Per day", "Payable days", "Earned", "Extra", "Deductions", "Net pay"].map((h) => <th key={h} scope="col" className="px-3 py-3 text-right font-medium">{h}</th>)}<th /></tr></thead>
            <tbody>
              {rows.map((r) => {
                const x = r.result;
                return (
                  <tr key={r.userId} className="border-t border-line hover:bg-surface-2">
                    {picking && <td className="pl-3">{r.slip && !r.slip.paidOn && <Pick on={picked.includes(r.slip.id)} name={r.name} toggle={() => setPicked((p) => (p.includes(r.slip!.id) ? p.filter((i) => i !== r.slip!.id) : [...p, r.slip!.id]))} />}</td>}
                    <th scope="row" className="px-3 py-3 text-left font-medium"><button type="button" onClick={() => setOpenId(r.userId)} className="flex min-h-11 items-center gap-3 text-left"><Avatar name={r.name} image={r.image} size={36} /><span className="whitespace-nowrap">{r.name}<span className="block text-[13px] font-normal text-muted">{r.team ?? "No team"}</span></span></button></th>
                    <td className={num}>{x.monthlyPaise ? formatPaise(x.monthlyPaise) : <Pill tone="red">Not set</Pill>}</td><td className={num}>{formatPaise(x.perDayPaise)}</td><td className={num}>{x.payableDays} / {x.daysInMonth}</td><td className={num}>{formatPaise(x.grossPaise)}</td>
                    <td className={num}>{formatPaise(x.extraDayPaise + x.bonusPaise)}</td><td className={num}>{formatPaise(x.latePenaltyPaise + x.advancePaise + x.otherDeductionPaise)}</td><td className={cn(num, "text-lg font-semibold")}>{formatPaise(x.netPaise)}</td>
                    <td className="px-3 text-right">{r.slip && <Pill tone={r.slip.paidOn ? "green" : "amber"}>{r.slip.paidOn ? "Paid" : "To pay"}</Pill>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="divide-y divide-line lg:hidden">
          {rows.map((r) => (
            <li key={r.userId} className="flex items-center gap-1">
              {final && r.slip && !r.slip.paidOn && <Pick on={picked.includes(r.slip.id)} name={r.name} toggle={() => setPicked((p) => (p.includes(r.slip!.id) ? p.filter((i) => i !== r.slip!.id) : [...p, r.slip!.id]))} />}
              <button type="button" onClick={() => setOpenId(r.userId)} className="press flex min-h-18 flex-1 items-center gap-3 rounded-[20px] px-2 py-3 text-left">
                <Avatar name={r.name} image={r.image} />
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.name}</span><span className="tnum block text-[13px] text-muted">{r.result.monthlyPaise ? `${r.result.payableDays} of ${r.result.daysInMonth} days` : "Salary not set"}</span></span>
                <span className="text-right"><span className="tnum block font-semibold">{formatPaise(r.result.netPaise)}</span>{r.slip && <span className={cn("text-[13px]", r.slip.paidOn ? "text-green-text" : "text-amber-text")}>{r.slip.paidOn ? "Paid" : "To pay"}</span>}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {final && unpaid.length > 0 && <div className="mt-3"><Pay ids={picked.length ? picked : unpaid.map((r) => r.slip!.id)} all={!picked.length} onDone={() => setPicked([])} /></div>}
      <Sheet wide open={!!row} onOpenChange={(o) => !o && setOpenId(null)} title={row?.name ?? ""} description={row && `${row.result.payableDays} payable days out of ${row.result.daysInMonth}`}>{row && <Detail month={month} row={row} final={final} />}</Sheet>
    </>
  );
}

function Pick({ on, name, toggle }: { on: boolean; name: string; toggle: () => void }) {
  return <button type="button" role="checkbox" aria-checked={on} aria-label={`Select ${name}`} onClick={toggle} className="press flex size-11 items-center justify-center"><span className={cn("size-6 rounded-lg border-2", on ? "border-primary bg-primary shadow-[inset_0_0_0_4px_var(--surface)]" : "border-grey")} /></button>;
}

function Detail({ month, row, final }: { month: string; row: PayRow; final: boolean }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [f, setF] = useState({ kind: "bonus", amount: "", note: "" });
  const x = row.result, c = x.counts;
  const lines: [string, string, boolean?][] = [
    [`Earned (${x.payableDays} days)`, formatPaise(x.grossPaise)],
    ...(x.extraDayPaise ? [[`Extra days (${c.extraDays})`, formatPaise(x.extraDayPaise)] as [string, string]] : []),
    ...(x.latePenaltyPaise ? [[`Late marks (${c.late} late, ${x.latePenaltyDays} days)`, `−${formatPaise(x.latePenaltyPaise)}`] as [string, string]] : []),
  ];
  const days = [["Present", c.present], ["Late", c.late], ["Half days", c.halfDays], ["Absent", c.absent], ["Paid leave", c.paidLeave], ["Unpaid leave", c.unpaidLeave], ["Holidays", c.holidays], ["Week offs", c.weekOffs]].filter((d) => d[1]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">{days.map(([k, n]) => <Pill key={k}>{k} <b className="tnum ml-1 font-semibold">{n}</b></Pill>)}</div>
      <dl className="tnum divide-y divide-line">
        <div className="flex justify-between gap-4 py-2.5 text-muted"><dt>Monthly salary, {formatPaise(x.perDayPaise)} per day</dt><dd>{formatPaise(x.monthlyPaise)}</dd></div>
        {lines.map(([k, val]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt>{k}</dt><dd>{val}</dd></div>)}
        {row.adjustments.map((a, i) => (
          <div key={a.id ?? i} className="flex min-h-12 items-center justify-between gap-3 py-1">
            <dt className="min-w-0 flex-1">{KIND[a.kind]}<span className="block text-[13px] text-muted">{a.note}</span></dt><dd>{minus(a.kind) && "−"}{formatPaise(a.amountPaise)}</dd>
            {!final && a.id && <ActButton size="icon" variant="ghost" aria-label={`Remove ${KIND[a.kind].toLowerCase()}`} success="Removed" run={() => removeAdjustment({ id: a.id })}><Trash2 /></ActButton>}
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 py-3 font-semibold"><dt>Net pay</dt><dd className="text-[28px] tracking-tight">{formatPaise(x.netPaise)}</dd></div>
      </dl>
      {final && row.slip ? (
        <div className="flex flex-wrap items-center gap-2">
          <a className={buttonStyle({ variant: "primary" })} href={`/api/payslips/${row.slip.id}`}><Download /> Payslip</a>
          <ActButton variant="soft" success="Payslip emailed" run={() => resendPayslip({ payslipId: row.slip!.id })}><Mail /> {row.slip.emailed ? "Email again" : "Email payslip"}</ActButton>
          {row.slip.paidOn && <span className="text-muted">Paid {formatDate(row.slip.paidOn)}, {row.slip.mode}</span>}
        </div>
      ) : !final && (
        <form className="space-y-3 rounded-[24px] bg-surface-2 p-4" onSubmit={(e) => { e.preventDefault(); act(() => addAdjustment({ month, userId: row.userId, kind: f.kind, amount: Number(f.amount), note: f.note }), { success: "Added", onOk: () => { setF({ ...f, amount: "", note: "" }); router.refresh(); } }); }}>
          <p className="font-semibold">Add a bonus or deduction</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">{(p) => <Select {...p} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
            <Field label="Amount (₹)">{(p) => <Input {...p} type="number" min={1} step="0.01" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />}</Field>
          </div>
          <Field label="Note" hint="Shown on the payslip.">{(p) => <Input {...p} required minLength={2} maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />}</Field>
          <Button type="submit" busy={busy}>Add</Button>
        </form>
      )}
    </div>
  );
}

function Pay({ ids, all, onDone }: { ids: string[]; all: boolean; onDone: () => void }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [open, setOpen] = useState(false);
  const [paidOn, setPaidOn] = useState(() => new Date(Date.now() + 19_800_000).toISOString().slice(0, 10));
  const [mode, setMode] = useState("Bank transfer");
  return (
    <Sheet open={open} onOpenChange={setOpen} title={`Mark ${ids.length} as paid`} description="This only records the payment. It does not send any money." trigger={<Button size="lg" className="max-sm:w-full">Mark {all ? "all" : ids.length} as paid</Button>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => markPaid({ payslipIds: ids, paidOn, mode }), { success: "Marked as paid", onOk: () => { setOpen(false); onDone(); router.refresh(); } }); }}>
        <Field label="Paid on">{(p) => <Input {...p} type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />}</Field>
        <Field label="How">{(p) => <Select {...p} value={mode} onChange={(e) => setMode(e.target.value)}>{["Bank transfer", "UPI", "Cash", "Cheque"].map((m) => <option key={m}>{m}</option>)}</Select>}</Field>
        <Button type="submit" size="lg" block busy={busy}>Mark as paid</Button>
      </form>
    </Sheet>
  );
}

export function FinaliseButton({ month, label, people, total }: { month: string; label: string; people: number; total: number }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen} title={`Finalise ${label}?`} trigger={<Button>Finalise</Button>}>
      <p className="mb-6 text-muted">{people} {people === 1 ? "payslip" : "payslips"} worth {formatPaise(total)} will be created and emailed. Attendance for {label} is locked until you reopen it.</p>
      <Button size="lg" block busy={busy} onClick={() => act(() => finalisePayroll({ month }), { success: `${label} is final. Payslips are on their way.`, onOk: () => { setOpen(false); router.refresh(); } })}>Finalise and send payslips</Button>
    </Sheet>
  );
}

export function ReopenButton({ month, label }: { month: string; label: string }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <Sheet open={open} onOpenChange={setOpen} title={`Reopen ${label}?`} description="Payslips are hidden until you finalise again. Finalising makes new ones." trigger={<Button variant="soft">Reopen</Button>}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); act(() => reopenPayroll({ month, reason }), { success: `${label} is open again`, onOk: () => { setOpen(false); router.refresh(); } }); }}>
        <Field label="Reason">{(p) => <Textarea {...p} rows={2} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        <Button type="submit" size="lg" block busy={busy}>Reopen month</Button>
      </form>
    </Sheet>
  );
}
