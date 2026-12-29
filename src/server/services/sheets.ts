import "server-only";
import ExcelJS from "exceljs";

export interface SheetSpec { name: string; columns: { header: string; width?: number; format?: string }[]; rows: (string | number | null)[][] }

/** Text that starts like a formula is escaped, so a note cannot run code when the file is opened. */
const safe = (v: string | number | null) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function toCsv(s: SheetSpec) {
  const cell = (v: string | number | null) => {
    const x = String(safe(v) ?? "");
    return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
  };
  return `\uFEFF${[s.columns.map((c) => c.header), ...s.rows].map((r) => r.map(cell).join(",")).join("\r\n")}`;
}

export async function toXlsx(sheets: SheetSpec[]) {
  const wb = new ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = s.columns.map((c) => ({ header: c.header, width: c.width ?? 16, style: c.format ? { numFmt: c.format } : {} }));
    ws.getRow(1).font = { bold: true };
    for (const r of s.rows) ws.addRow(r.map(safe));
    if (s.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columns.length } };
  }
  return wb.xlsx.writeBuffer();
}

export async function download(name: string, format: string | null, sheets: SheetSpec[]) {
  const head = (type: string, ext: string) => ({ "Content-Type": type, "Content-Disposition": `attachment; filename="${name}.${ext}"`, "Cache-Control": "private, no-store" });
  if (format === "csv") return new Response(toCsv(sheets[0]), { headers: head("text/csv; charset=utf-8", "csv") });
  return new Response(new Uint8Array(await toXlsx(sheets)), { headers: head("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx") });
}
