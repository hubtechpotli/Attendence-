import "server-only";
import type { GridRow } from "@/components/admin/attendance-table";
import { db } from "@/db";
import { type DateStr, istSeconds, secondsToHM } from "@/domain/time";
import { loadDays } from "./services/days";
import { tally } from "./services/stats";

/** Attendance shaped for the day list and month grid. */
export async function attendanceGrid(f: { start: DateStr; end: DateStr; teamId?: string | null; userIds?: string[] }) {
  const { people, days, dates } = await loadDays(db, f);
  const hm = (d: Date | null | undefined) => (d ? secondsToHM(istSeconds(d)) : "");
  const rows: GridRow[] = people.map((p) => ({
    id: p.id, name: p.name, team: p.team, image: p.image, rate: tally(days.get(p.id)!).rate,
    days: days.get(p.id)!.map((d) => ({
      userId: p.id, name: p.name, date: d.date, status: d.status, holiday: d.holiday, checkIn: hm(d.row?.checkInAt), checkOut: hm(d.row?.checkOutAt), note: d.row?.note ?? null, source: d.row?.source ?? null,
      selfie: d.row?.selfieFileId ?? null, map: d.row?.lat != null ? `https://www.google.com/maps?q=${d.row.lat},${d.row.lng}` : null, outside: !!d.row?.outsideOffice, reportMissing: !!d.row?.reportMissing,
    })),
  }));
  return { rows, dates };
}
