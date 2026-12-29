"use client";
import { FileUp, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ComponentProps, useState } from "react";
import { importEmployees } from "@/actions/employees";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { csvObjects } from "@/lib/csv";
import { useAct } from "@/lib/use-act";
import { EmployeeForm } from "./employee-form";

type FormProps = Omit<ComponentProps<typeof EmployeeForm>, "onDone">;
export function EmployeeSheet({ label, title, variant, ...p }: FormProps & { label: string; title: string; variant?: "primary" | "soft" }) {
  const [open, setOpen] = useState(false);
  return <Sheet open={open} onOpenChange={setOpen} title={title} trigger={<Button variant={variant}>{!p.id && <Plus />} {label}</Button>}><EmployeeForm {...p} onDone={() => setOpen(false)} /></Sheet>;
}

const SAMPLE = "name,email,team,designation,phone,joining_date,salary\r\nAsha Rao,asha@yourcompany.com,Product,Product executive,9000000000,2026-01-15,25000\r\n";

export function ImportEmployees() {
  const router = useRouter();
  const { act, busy } = useAct();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [error, setError] = useState<string | null>(null);
  const read = async (f: File | undefined) => {
    if (!f) return;
    const list = csvObjects(await f.text());
    const bad = !list.length ? "This file has no rows." : !("name" in list[0]) || !("email" in list[0]) ? "The first row must have name and email columns." : null;
    setError(bad);
    setRows(bad ? [] : list);
  };
  return (
    <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setRows([]); setError(null); } }} title="Import people" description="Each person gets an invite email. If any row has a mistake, nobody is added." trigger={<Button variant="outline"><FileUp /> Import</Button>}>
      <div className="space-y-4">
        <a className="inline-flex min-h-11 items-center underline underline-offset-4" download="dayroll-people.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE)}`}>Download the sample file</a>
        <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-input border-2 border-dashed border-line px-4 text-center"><span className="font-medium">Choose a CSV file</span><span className="text-[13px] text-muted">Dates as 2026-01-15, salary per month in rupees</span><input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {error && <p role="alert" className="text-red-text">{error}</p>}
        {rows.length > 0 && (
          <>
            <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-input bg-surface-2 px-4">{rows.map((r, i) => <li key={i} className="py-2.5"><span className="font-medium">{r.name}</span> <span className="text-muted">{r.email}{r.team && `, ${r.team}`}</span></li>)}</ul>
            <Button size="lg" block busy={busy} onClick={() => act(() => importEmployees({ rows }), { success: `${rows.length} ${rows.length === 1 ? "person" : "people"} invited`, onOk: () => { setOpen(false); setRows([]); router.refresh(); }, onFail: () => setError("Fix the row named in the message, then choose the file again.") })}>Add {rows.length} {rows.length === 1 ? "person" : "people"}</Button>
          </>
        )}
      </div>
    </Sheet>
  );
}
