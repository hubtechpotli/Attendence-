"use client";
import { CalendarPlus, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addHoliday, importHolidays, removeHoliday } from "@/actions/holidays";
import { Confirm } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Sheet } from "@/components/ui/sheet";
import { formatDate } from "@/domain/time";
import { cn } from "@/lib/cn";
import { useAct } from "@/lib/use-act";

export function AddHoliday({ teams, today }: { teams: { id: string; name: string }[]; today: string }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", startDate: today, endDate: today, teamIds: [] as string[] });
  const chip = (on: boolean) => cn("press h-11 rounded-full px-5 font-medium", on ? "bg-primary text-on-primary" : "bg-surface-2");
  return (
    <Sheet open={open} onOpenChange={setOpen} title="Add a holiday" description="Everyone affected gets a message." trigger={<Button><Plus /> Add holiday</Button>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => addHoliday(f), { success: `${f.name} added`, onOk: () => { setOpen(false); setF({ ...f, name: "", teamIds: [] }); router.refresh(); } }); }}>
        <Field label="Name">{(p) => <Input {...p} required maxLength={80} placeholder="Diwali" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First day">{(p) => <Input {...p} type="date" required value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value, endDate: f.endDate < e.target.value ? e.target.value : f.endDate })} />}</Field>
          <Field label="Last day">{(p) => <Input {...p} type="date" required min={f.startDate} value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} />}</Field>
        </div>
        <fieldset><legend className="mb-2 text-sm font-medium">Who is off</legend><div className="flex flex-wrap gap-2"><button type="button" aria-pressed={!f.teamIds.length} className={chip(!f.teamIds.length)} onClick={() => setF({ ...f, teamIds: [] })}>Everyone</button>{teams.map((t) => { const on = f.teamIds.includes(t.id); return <button key={t.id} type="button" aria-pressed={on} className={chip(on)} onClick={() => setF({ ...f, teamIds: on ? f.teamIds.filter((x) => x !== t.id) : [...f.teamIds, t.id] })}>{t.name}</button>; })}</div></fieldset>
        <Button type="submit" size="lg" block busy={busy}>Add holiday</Button>
      </form>
    </Sheet>
  );
}

export function ImportIndia({ year, list, approximate }: { year: number; list: { date: string; name: string }[]; approximate: boolean }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(() => list.map((h) => ({ ...h, on: true })));
  const picked = rows.filter((r) => r.on);
  return (
    <Sheet open={open} onOpenChange={setOpen} title={`India holidays ${year}`} description={approximate ? "Only fixed-date holidays are listed for this year. Add festivals by hand." : "Festival dates can shift by a day with the moon. Check them, then add."} trigger={<Button variant="outline"><CalendarPlus /> India list</Button>}>
      {!list.length ? <p className="pb-4 text-muted">Every suggested holiday for {year} is already added.</p> : (
        <>
          <ul className="mb-4 max-h-[50vh] space-y-1 overflow-y-auto">
            {rows.map((r, i) => (
              <li key={i} className={cn("flex items-center gap-2 rounded-input bg-surface-2 p-2", !r.on && "opacity-50")}>
                <input type="checkbox" checked={r.on} aria-label={`Include ${r.name}`} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} className="mx-2 size-5 shrink-0 accent-[var(--primary)]" />
                <span className="min-w-0 flex-1 font-medium">{r.name}</span>
                <input type="date" aria-label={`Date for ${r.name}`} value={r.date} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} className="h-11 rounded-xl bg-surface" />
              </li>
            ))}
          </ul>
          <Button size="lg" block busy={busy} disabled={!picked.length} onClick={() => act(() => importHolidays({ items: picked.map(({ date, name }) => ({ date, name })) }), { success: `${picked.length} holidays added`, onOk: () => { setOpen(false); router.refresh(); } })}>Add {picked.length} holidays</Button>
        </>
      )}
    </Sheet>
  );
}

export function RemoveHoliday({ id, name, date }: { id: string; name: string; date: string }) {
  return <Confirm danger trigger={<Button size="icon" variant="ghost" aria-label={`Remove ${name}`}><Trash2 /></Button>} title={`Remove ${name}?`} action="Remove holiday" success={`${name} removed`} run={() => removeHoliday({ id })}>{formatDate(date, { weekday: "long", day: "numeric", month: "long" })} becomes a normal day again.</Confirm>;
}
