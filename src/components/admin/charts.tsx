"use client";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate } from "@/domain/time";

const short = (d: string) => formatDate(d, { day: "numeric", month: "short" });
const axis = { tick: { fill: "var(--muted)", fontSize: 12 }, tickLine: false, axisLine: false } as const;

function Tip({ active, label, payload, names }: { active?: boolean; label?: string; payload?: { dataKey: string; value: number; color: string }[]; names: Record<string, string> }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl bg-primary px-4 py-3 text-on-primary">
      <p className="text-[13px] opacity-75">{short(String(label))}</p>
      {payload.map((p) => <p key={p.dataKey} className="tnum flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: p.color }} />{names[p.dataKey]} <b className="ml-auto pl-3 font-semibold">{p.value}</b></p>)}
    </div>
  );
}

export function AttendanceTrend({ data }: { data: { date: string; onTime: number; late: number; absent: number }[] }) {
  return (
    <figure>
      <div className="h-56" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 0, left: -28, bottom: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" tickFormatter={short} minTickGap={36} {...axis} />
            <YAxis allowDecimals={false} {...axis} />
            <Tooltip cursor={{ fill: "var(--surface-2)" }} content={<Tip names={{ onTime: "On time or half day", late: "Late", absent: "Absent" }} />} />
            <Bar dataKey="onTime" stackId="a" fill="var(--green)" isAnimationActive={false} />
            <Bar dataKey="late" stackId="a" fill="var(--amber)" isAnimationActive={false} />
            <Bar dataKey="absent" stackId="a" fill="var(--red)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">{[["var(--green)", "On time or half day"], ["var(--amber)", "Late"], ["var(--red)", "Absent"]].map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: c }} />{l}</span>)}</figcaption>
    </figure>
  );
}

export function OutputTrend({ data }: { data: { date: string; value: number }[] }) {
  return (
    <div className="h-56" role="img" aria-label={`Items reported per day, ${data.reduce((n, d) => n + d.value, 0)} in total`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="date" tickFormatter={short} minTickGap={36} {...axis} />
          <YAxis allowDecimals={false} {...axis} />
          <Tooltip content={<Tip names={{ value: "Items" }} />} />
          <Area dataKey="value" type="monotone" stroke="var(--ink)" strokeWidth={2.5} fill="var(--ink)" fillOpacity={0.07} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
