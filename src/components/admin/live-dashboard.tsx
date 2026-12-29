"use client";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { NumberRoll } from "@/components/number-roll";
import { Avatar, BrandDot, Card, CardTitle, EmptyState, HighlightCard, Pill, SegmentedBar, StatTile, StatusPill } from "@/components/ui/kit";
import { formatHM, formatTime } from "@/domain/time";
import { cn } from "@/lib/cn";
import type { LivePerson, LiveToday } from "@/server/services/stats";

const client = new QueryClient();
export function LiveDashboard(p: { initial: LiveToday; admin: boolean }) {
  return <QueryClientProvider client={client}><Live {...p} /></QueryClientProvider>;
}

const REPORT = { submitted: { tone: "green", label: "Report sent" }, draft: { tone: "amber", label: "Report started" }, none: { tone: "grey", label: "No report yet" } } as const;
type Tab = "missing" | "in" | "all";

function Live({ initial, admin }: { initial: LiveToday; admin: boolean }) {
  const { data: d, isError } = useQuery({
    queryKey: ["live", admin],
    initialData: initial,
    refetchInterval: 20_000,
    queryFn: async () => {
      const r = await fetch("/api/admin/live");
      if (r.status === 401) window.location.replace("/login?ended=1");
      if (!r.ok) throw new Error("live");
      return (await r.json()) as LiveToday;
    },
  });
  const c = d.counts;
  const [tab, setTab] = useState<Tab>("missing");
  const isIn = (p: LivePerson) => ["present", "late", "half_day", "extra_day"].includes(p.status);
  const groups: Record<Tab, LivePerson[]> = { missing: d.people.filter((p) => p.status === "pending" || p.status === "absent"), in: d.people.filter(isIn), all: d.people };
  const cameIn = c.present + c.late + c.half;
  const link = (id: string) => (admin ? `/admin/employees/${id}` : `/team?person=${id}`);
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-[1.15fr_2fr]">
        <HighlightCard className="flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium">{d.dayOff ? "Day off today" : "At work now"}</p>
            <p className="flex items-center gap-1.5 text-[13px] text-on-accent-muted" role="status"><span aria-hidden className={cn("size-2 rounded-full bg-on-accent", !isError && "animate-shimmer")} />{isError ? "Reconnecting" : "Live"}</p>
          </div>
          <div>
            <p className="text-[64px] leading-none font-semibold tracking-tighter"><NumberRoll value={cameIn} /><span className="text-[28px] tracking-tight text-on-accent-muted"> of {c.total}</span></p>
            <p className="mt-2 text-on-accent-muted">Check-in closes at {formatHM(d.checkInClose)}, reports lock at {formatHM(d.reportCutoff)}</p>
          </div>
        </HighlightCard>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatTile label="On time" tone="green" value={<NumberRoll value={c.present} />} />
          <StatTile label="Late" tone="amber" value={<NumberRoll value={c.late} />} sub={c.half ? `${c.half} half day` : undefined} />
          <StatTile label="Absent" tone="red" value={<NumberRoll value={c.absent} />} />
          <StatTile label="On leave" tone="blue" value={<NumberRoll value={c.leave} />} />
          <StatTile label="Not marked yet" tone="grey" value={<NumberRoll value={c.unmarked} />} />
          <StatTile label="Reports in" value={<><NumberRoll value={c.submitted} /><span className="text-xl text-muted"> / {c.submitted + c.pendingReports}</span></>} />
        </div>
      </div>

      {admin && d.pending.leave + d.pending.regularisation > 0 && (
        <Link href="/admin/requests" className="card press flex min-h-16 items-center gap-3 px-5 py-3 hover:bg-surface-2">
          <span className="tnum flex size-9 items-center justify-center rounded-full bg-red font-semibold text-white">{d.pending.leave + d.pending.regularisation}</span>
          <span className="flex-1 font-medium">{[d.pending.leave && `${d.pending.leave} leave ${d.pending.leave === 1 ? "request" : "requests"}`, d.pending.regularisation && `${d.pending.regularisation} missed ${d.pending.regularisation === 1 ? "check-in" : "check-ins"}`].filter(Boolean).join(" and ")} waiting for you</span>
          <ChevronRight className="size-5 text-muted" />
        </Link>
      )}

      <div className="grid items-start gap-3 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <div className="scroll-x mb-3 flex gap-1 rounded-full bg-surface-2 p-1" role="tablist" aria-label="People today">
            {([["missing", "Missing"], ["in", "At work"], ["all", "Everyone"]] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("press h-11 flex-1 rounded-full px-4 font-medium whitespace-nowrap", tab === k ? "bg-primary text-on-primary" : "text-muted")}>{label} <span className="tnum opacity-70">{groups[k].length}</span></button>
            ))}
          </div>
          {!groups[tab].length ? (
            <EmptyState title={tab === "missing" ? "Nobody is missing" : tab === "in" ? "Nobody has clocked in yet" : "No employees yet"}>{tab === "missing" ? "Everyone expected today has clocked in or is on leave." : tab === "in" ? "Names appear here the moment someone clocks in." : "Add people from Employees."}</EmptyState>
          ) : (
            <ul className="grid gap-x-6 md:grid-cols-2">
              {groups[tab].map((p) => (
                <li key={p.id}>
                  <Link href={link(p.id)} className="press -mx-2 flex min-h-16 items-center gap-3 rounded-[20px] px-2 py-2 hover:bg-surface-2">
                    <Avatar name={p.name} image={p.image} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.name}</span>
                      <span className="tnum block truncate text-[13px] text-muted">{p.checkInAt ? `In ${formatTime(p.checkInAt)}${p.outside ? ", outside office" : ""}` : (p.team ?? "No team")}</span>
                    </span>
                    {isIn(p) && tab === "in" ? <Pill tone={REPORT[p.report].tone}>{REPORT[p.report].label}</Pill> : <StatusPill status={p.status} />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-3">
          <Output title="Work done by brand" rows={d.outputByBrand} dots />
          {admin && <Output title="Work done by team" rows={d.outputByTeam} />}
          <Card>
            <CardTitle>Reports today</CardTitle>
            <SegmentedBar label="Reports" parts={[{ tone: "green", label: "Sent", value: c.submitted }, { tone: "grey", label: "Pending", value: c.pendingReports }]} />
            <p className="mt-3 text-muted">{c.submitted + c.pendingReports === 0 ? "Reports open once people clock in." : c.pendingReports === 0 ? "Everyone at work has sent a report." : `${c.pendingReports} still to come.`}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function Output({ title, rows, dots, action }: { title: string; rows: { name: string; value: number; color?: string | null }[]; dots?: boolean; action?: React.ReactNode }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card>
      <CardTitle action={action}>{title}</CardTitle>
      {!rows.length && <p className="text-muted">Totals appear as reports come in.</p>}
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.name}>
            <div className="mb-1 flex items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-2 truncate">{dots && <BrandDot color={r.color ?? null} />}{r.name}</span><span className="tnum font-semibold">{r.value.toLocaleString("en-IN")}</span></div>
            <div className="h-2 rounded-full bg-surface-2"><div className="h-full rounded-full bg-ink" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? undefined }} /></div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
