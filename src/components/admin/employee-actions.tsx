"use client";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { endUserSession, kickUser, sendPasswordLink, setAccountEnabled, setSalary } from "@/actions/employees";
import { addLeaveFor, adjustLeaveBalance } from "@/actions/leave";
import { ActButton, Confirm } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented, Textarea } from "@/components/ui/form";
import { Sheet } from "@/components/ui/sheet";
import { useAct } from "@/lib/use-act";

function FormSheet({ label, title, description, submit, success, run, children }: { label: string; title: string; description?: string; submit: string; success: string; run: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { act, busy } = useAct();
  return (
    <Sheet open={open} onOpenChange={setOpen} title={title} description={description} trigger={<Button variant="soft">{label}</Button>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(run, { success, onOk: () => { setOpen(false); router.refresh(); } }); }}>{children}<Button type="submit" size="lg" block busy={busy}>{submit}</Button></form>
    </Sheet>
  );
}

export function SalaryForm({ userId, today }: { userId: string; today: string }) {
  const [f, setF] = useState({ amount: "", effectiveFrom: today });
  return (
    <FormSheet label="Change salary" title="Change salary" description="Past months keep the old amount. A change mid-month is split by day." submit="Save salary" success="Salary saved" run={() => setSalary({ userId, amount: Number(f.amount), effectiveFrom: f.effectiveFrom })}>
      <Field label="Monthly salary (₹)">{(p) => <Input {...p} type="number" inputMode="numeric" min={1} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />}</Field>
      <Field label="Starts on">{(p) => <Input {...p} type="date" required value={f.effectiveFrom} onChange={(e) => setF({ ...f, effectiveFrom: e.target.value })} />}</Field>
    </FormSheet>
  );
}

export function LeaveTools({ userId, today }: { userId: string; today: string }) {
  const [l, setL] = useState<{ kind: "paid" | "unpaid" | "half_day"; startDate: string; endDate: string; reason: string }>({ kind: "paid", startDate: today, endDate: today, reason: "" });
  const [b, setB] = useState({ delta: "", note: "" });
  return (
    <>
      <FormSheet label="Add leave" title="Add leave" description="Approved right away and filled into attendance." submit="Add leave" success="Leave added" run={() => addLeaveFor({ ...l, userId })}>
        <Segmented label="Type" value={l.kind} onChange={(kind) => setL({ ...l, kind })} options={[{ value: "paid", label: "Paid" }, { value: "unpaid", label: "Unpaid" }, { value: "half_day", label: "Half day" }]} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="First day">{(p) => <Input {...p} type="date" required value={l.startDate} onChange={(e) => setL({ ...l, startDate: e.target.value, endDate: l.endDate < e.target.value ? e.target.value : l.endDate })} />}</Field>
          {l.kind !== "half_day" && <Field label="Last day">{(p) => <Input {...p} type="date" required min={l.startDate} value={l.endDate} onChange={(e) => setL({ ...l, endDate: e.target.value })} />}</Field>}
        </div>
        <Field label="Reason">{(p) => <Textarea {...p} rows={2} required minLength={3} value={l.reason} onChange={(e) => setL({ ...l, reason: e.target.value })} />}</Field>
      </FormSheet>
      <FormSheet label="Adjust balance" title="Adjust leave balance" submit="Save adjustment" success="Balance updated" run={() => adjustLeaveBalance({ userId, delta: Number(b.delta), note: b.note })}>
        <Field label="Days to add" hint="Use a minus sign to take days away.">{(p) => <Input {...p} type="number" step="0.5" required value={b.delta} onChange={(e) => setB({ ...b, delta: e.target.value })} />}</Field>
        <Field label="Reason">{(p) => <Input {...p} required minLength={3} value={b.note} onChange={(e) => setB({ ...b, note: e.target.value })} />}</Field>
      </FormSheet>
    </>
  );
}

export function AccountActions({ userId, name, banned, hasPassword, today, self }: { userId: string; name: string; banned: boolean; hasPassword: boolean; today: string; self: boolean }) {
  const [last, setLast] = useState(today);
  if (self) return <p className="text-muted">This is you. Change your password and devices in Account.</p>;
  if (banned) return <Confirm trigger={<Button>Turn account back on</Button>} title={`Turn ${name}'s account back on?`} action="Turn on" success={`${name} can sign in again`} run={() => setAccountEnabled({ userId, enabled: true, lastWorkingDate: null })}>They can sign in with their old password. Their last working date is cleared.</Confirm>;
  return (
    <div className="flex flex-wrap gap-2">
      {hasPassword ? (
        <>
          <ActButton variant="soft" success="Reset link sent" run={() => sendPasswordLink({ userId, force: false })}>Send password reset</ActButton>
          <Confirm trigger={<Button variant="soft">Force password reset</Button>} title={`Make ${name} set a new password?`} action="Force reset" success="Signed out and reset link sent" run={() => sendPasswordLink({ userId, force: true })}>Their current password stops working and they are signed out everywhere. A reset link goes to their email.</Confirm>
        </>
      ) : <ActButton variant="soft" success="Invite sent again" run={() => sendPasswordLink({ userId, force: false })}>Send invite again</ActButton>}
      <Confirm trigger={<Button variant="soft">Sign out everywhere</Button>} title={`Sign ${name} out everywhere?`} action="Sign out" success={`${name} was signed out`} run={() => kickUser({ userId })}>Every device is signed out on its next tap. They can sign in again.</Confirm>
      <Confirm danger trigger={<Button variant="danger">Disable account</Button>} title={`Disable ${name}'s account?`} action="Disable account" success={`${name}'s account is disabled`} run={() => setAccountEnabled({ userId, enabled: false, lastWorkingDate: last || null })}>
        <p>They are signed out at once and cannot sign in. Attendance, reports and payslips are kept.</p>
        <Field label="Last working date" hint="Pay is worked out up to this day.">{(p) => <Input {...p} type="date" value={last} onChange={(e) => setLast(e.target.value)} />}</Field>
      </Confirm>
    </div>
  );
}

export function EndSession({ userId, sessionId }: { userId: string; sessionId: string }) {
  return <ActButton size="sm" variant="soft" success="Device signed out" run={() => endUserSession({ userId, sessionId })}>Sign out</ActButton>;
}

