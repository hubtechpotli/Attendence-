import { db } from "@/db";
import { can } from "@/domain/roles";
import { addDays, dateRange, formatTime, isValidDate, isValidMonth, istDate, monthEnd, monthOf, monthStart } from "@/domain/time";
import { STATUS_CODE, STATUS_LABEL } from "@/lib/status";
import { now as clock } from "@/server/clock";
import { writeAudit } from "@/server/audit";
import { clientIp } from "@/server/request";
import { loadDays } from "@/server/services/days";
import { computeMonth } from "@/server/services/payroll";
import { itemRows } from "@/server/services/reports";
import { download, type SheetSpec } from "@/server/services/sheets";
import { tally } from "@/server/services/stats";
import { getViewer } from "@/server/viewer";

const rupees = "#,##0.00";

function itemSheet(items: Awaited<ReturnType<typeof itemRows>>): SheetSpec {
  return { name: "Work items", columns: [{ header: "Date", width: 12 }, { header: "Name", width: 24 }, { header: "Team", width: 20 }, { header: "Brand", width: 20 }, { header: "Activity", width: 22 }, { header: "Quantity", width: 10 }, { header: "Unit", width: 12 }, { header: "Note", width: 32 }, { header: "Proof", width: 40 }], rows: items.map((i) => [i.date, i.person, i.team, i.brand, i.activity, i.quantity, i.unit, i.note, i.proofUrl]) };
}

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const v = await getViewer();
  // Relative, because behind Render the request carries an internal address.
  if (!v) return new Response(null, { status: 303, headers: { Location: "/login?ended=1" } });
  const { kind } = await params;
  const q = new URL(req.url).searchParams;
  const today = istDate(clock());
  const month = isValidMonth(q.get("month") ?? "") ? q.get("month")! : monthOf(today);
  const uuid = (k: string) => { const x = q.get(k); return x && /^[0-9a-f-]{36}$/i.test(x) ? x : undefined; };
  const format = q.get("format");
  const denied = new Response("You do not have access to this download.", { status: 403 });

  if (kind === "mine") {
    const { days } = await loadDays(db, { start: monthStart(month), end: monthEnd(month), userIds: [v.id] });
    const items = await itemRows({ start: monthStart(month), end: monthEnd(month), userId: v.id });
    return download(`dayroll-${month}`, format, [
      { name: "Attendance", columns: [{ header: "Date", width: 12 }, { header: "Status" }, { header: "In" }, { header: "Out" }, { header: "Report missing" }, { header: "Note", width: 40 }], rows: (days.get(v.id) ?? []).filter((d) => d.status !== "upcoming" && d.status !== "none").map((d) => [d.date, d.holiday ?? STATUS_LABEL[d.status], d.row?.checkInAt ? formatTime(d.row.checkInAt) : "", d.row?.checkOutAt ? formatTime(d.row.checkOutAt) : "", d.row?.reportMissing ? "Yes" : "", d.row?.note ?? ""]) },
      itemSheet(items),
    ]);
  }
  if (!can.admin(v)) return denied;
  const log = (what: string) => db.transaction((tx) => writeAudit(tx, v, { action: "export", entity: kind, summary: `Downloaded ${what}` }, clientIp(req.headers)));

  if (kind === "attendance") {
    const { people, days, dates } = await loadDays(db, { start: monthStart(month), end: monthEnd(month), teamId: uuid("team") });
    await log(`attendance for ${month}`);
    return download(`attendance-${month}`, format, [
      { name: `Attendance ${month}`, columns: [{ header: "Name", width: 24 }, { header: "Team", width: 20 }, ...dates.map((d) => ({ header: String(Number(d.slice(8))), width: 4.5 })), ...["Present", "Late", "Half day", "Absent", "Leave", "Extra", "Reports missing", "Attendance %"].map((header) => ({ header, width: 12 }))], rows: people.map((p) => { const list = days.get(p.id)!; const m = tally(list); return [p.name, p.team, ...list.map((d) => STATUS_CODE[d.status]), m.present, m.late, m.half, m.absent, m.leave, m.extra, m.missingReports, m.rate]; }) },
      { name: "Check-ins", columns: [{ header: "Date", width: 12 }, { header: "Name", width: 24 }, { header: "Status" }, { header: "In" }, { header: "Out" }, { header: "Outside office" }, { header: "Changed by" }, { header: "Note", width: 40 }], rows: people.flatMap((p) => days.get(p.id)!.filter((d) => d.row).map((d) => [d.date, p.name, STATUS_LABEL[d.status], d.row!.checkInAt ? formatTime(d.row!.checkInAt) : "", d.row!.checkOutAt ? formatTime(d.row!.checkOutAt) : "", d.row!.outsideOffice ? "Yes" : "", d.row!.source === "self" ? "" : d.row!.source, d.row!.note ?? ""])) },
    ]);
  }
  if (kind === "reports") {
    const date = (k: string, fallback: string) => (isValidDate(q.get(k) ?? "") ? q.get(k)! : fallback);
    const start = date("from", addDays(today, -6)), end = date("to", today);
    if (end < start || dateRange(start, end).length > 370) return new Response("Pick a range of up to one year.", { status: 400 });
    const items = await itemRows({ start, end, userId: q.get("person")?.slice(0, 64) || undefined, teamId: uuid("team"), brandId: uuid("brand"), activityId: uuid("activity") });
    await log(`reports for ${start} to ${end}`);
    return download(`reports-${start}-to-${end}`, format, [itemSheet(items)]);
  }
  if (kind === "payroll") {
    if (!can.salary(v)) return denied;
    const lines = await computeMonth(db, month);
    await log(`payroll for ${month}`);
    const p = (n: number) => n / 100;
    return download(`payroll-${month}`, format, [
      {
        name: `Payroll ${month}`,
        columns: [{ header: "Name", width: 24 }, { header: "Team", width: 20 }, ...["Present", "Late", "Half days", "Absent", "Paid leave", "Unpaid leave", "Holidays", "Week offs", "Extra days", "Payable days"].map((header) => ({ header, width: 11 })), ...["Monthly salary", "Per day", "Earned", "Late penalty", "Extra day pay", "Bonus and incentives", "Advances", "Other deductions", "Net pay"].map((header) => ({ header, width: 15, format: rupees }))],
        rows: lines.map(({ person, result: r }) => [person.name, person.team, r.counts.present, r.counts.late, r.counts.halfDays, r.counts.absent, r.counts.paidLeave, r.counts.unpaidLeave, r.counts.holidays, r.counts.weekOffs, r.counts.extraDays, r.payableDays, p(r.monthlyPaise), p(r.perDayPaise), p(r.grossPaise), p(r.latePenaltyPaise), p(r.extraDayPaise), p(r.bonusPaise), p(r.advancePaise), p(r.otherDeductionPaise), p(r.netPaise)]),
      },
    ]);
  }
  return new Response("Not found", { status: 404 });
}
