import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { payslips, users } from "@/db/schema";
import { formatPaise } from "@/domain/money";
import { formatMonth } from "@/domain/time";
import { env } from "@/env";
import { sendEmail } from "../email";
import { notify } from "./notify";
import { renderPayslip } from "./payslip-pdf";

export async function deliverPayslips(ids: string[], inbox = true) {
  const rows = await db.select({ slip: payslips, name: users.name, email: users.email }).from(payslips).innerJoin(users, eq(users.id, payslips.userId)).where(inArray(payslips.id, ids));
  for (const { slip, name, email } of rows) {
    const month = formatMonth(slip.month);
    if (inbox) await notify([slip.userId], { type: "payslip", title: `Your ${month} payslip is ready`, body: `net pay ${formatPaise(slip.netPaise)}.`, href: "/profile/payslips" });
    try {
      await sendEmail({ to: email, template: "payslip", props: { name: name.split(" ")[0], month, net: formatPaise(slip.netPaise), url: `${env().BETTER_AUTH_URL}/profile/payslips` }, attachments: [{ filename: `Payslip-${slip.month}.pdf`, content: await renderPayslip(slip) }] });
      await db.update(payslips).set({ emailedAt: new Date() }).where(eq(payslips.id, slip.id));
    } catch (e) {
      console.error(`Payslip email failed for ${slip.id}`, e);
    }
  }
}
