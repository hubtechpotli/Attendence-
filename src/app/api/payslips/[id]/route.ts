import { eq } from "drizzle-orm";
import { db } from "@/db";
import { payrollRuns, payslips } from "@/db/schema";
import { can } from "@/domain/roles";
import { renderPayslip } from "@/server/services/payslip-pdf";
import { getViewer } from "@/server/viewer";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v) return new Response("Sign in first", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const [p] = await db.select({ slip: payslips, status: payrollRuns.status }).from(payslips).innerJoin(payrollRuns, eq(payrollRuns.id, payslips.runId)).where(eq(payslips.id, id));
  if (!p || (p.slip.userId !== v.id && !can.salary(v)) || (p.status !== "finalised" && !can.salary(v))) return new Response("Not found", { status: 404 });
  const pdf = await renderPayslip(p.slip);
  const name = p.slip.snapshot.employee.name.replace(/[^a-z0-9]+/gi, "-");
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Payslip-${p.slip.month}-${name}.pdf"`, "Cache-Control": "private, no-store" } });
}
