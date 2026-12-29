import "server-only";
import path from "node:path";
import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { PayslipSnapshot } from "@/db/schema";
import { formatPaise } from "@/domain/money";
import { formatDate, formatMonth } from "@/domain/time";

const dir = path.join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans");
Font.register({ family: "Geist", fonts: [{ src: path.join(dir, "Geist-Regular.ttf") }, { src: path.join(dir, "Geist-SemiBold.ttf"), fontWeight: 600 }] });
Font.registerHyphenationCallback((w) => [w]);

const c = { ink: "#0E0E10", muted: "#6B7280", line: "#E5E7EB", lime: "#EEF25C" };
const s = StyleSheet.create({
  page: { fontFamily: "Geist", fontSize: 10, color: c.ink, padding: 40 },
  row: { flexDirection: "row", justifyContent: "space-between" },
  muted: { color: c.muted },
  strong: { fontWeight: 600 },
  head: { fontSize: 18, fontWeight: 600 },
  section: { fontWeight: 600, fontSize: 11, marginTop: 20, marginBottom: 4 },
  line: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 0.7, borderBottomColor: c.line },
  net: { backgroundColor: c.lime, borderRadius: 14, padding: 16, marginTop: 18, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cell: { width: "33.33%", paddingVertical: 5 },
});
const money = (p: number) => formatPaise(p, { decimals: true });
const Line = ({ k, v }: { k: string; v: string }) => <View style={s.line}><Text>{k}</Text><Text>{v}</Text></View>;

export async function renderPayslip(slip: { month: string; snapshot: PayslipSnapshot; paidOn: string | null; paymentMode: string | null; id: string }) {
  const { result: r, employee: e, company, adjustments } = slip.snapshot;
  const plus = adjustments.filter((a) => a.kind === "bonus" || a.kind === "incentive");
  const minus = adjustments.filter((a) => a.kind === "advance" || a.kind === "deduction");
  const label = { bonus: "Bonus", incentive: "Incentive", advance: "Advance recovered", deduction: "Deduction" };
  const cells: [string, number][] = [["Present", r.counts.present], ["Late", r.counts.late], ["Half days", r.counts.halfDays], ["Absent", r.counts.absent], ["Paid leave", r.counts.paidLeave], ["Unpaid leave", r.counts.unpaidLeave], ["Holidays", r.counts.holidays], ["Week offs", r.counts.weekOffs], ["Extra days", r.counts.extraDays]];
  return renderToBuffer(
    <Document title={`Payslip ${formatMonth(slip.month)}`} author={company.name}>
      <Page size="A4" style={s.page}>
        <View style={s.row}>
          <View style={{ maxWidth: 300 }}>
            <Text style={s.head}>{company.name}</Text>
            {company.address ? <Text style={[s.muted, { marginTop: 3 }]}>{company.address}</Text> : null}
            {company.phone || company.taxId ? <Text style={s.muted}>{[company.phone, company.taxId].filter(Boolean).join("  ·  ")}</Text> : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.muted}>Payslip</Text>
            <Text style={[s.strong, { fontSize: 13 }]}>{formatMonth(slip.month)}</Text>
          </View>
        </View>
        <View style={[s.row, { marginTop: 24 }]}>
          <View>
            <Text style={[s.strong, { fontSize: 13 }]}>{e.name}</Text>
            <Text style={s.muted}>{[e.designation, e.team].filter(Boolean).join(", ") || e.email}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            {e.code ? <Text style={s.muted}>Employee code {e.code}</Text> : null}
            {e.joiningDate ? <Text style={s.muted}>Joined {formatDate(e.joiningDate)}</Text> : null}
          </View>
        </View>
        <Text style={s.section}>Attendance</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {cells.map(([k, v]) => <View key={k} style={s.cell}><Text><Text style={s.muted}>{k}  </Text><Text style={s.strong}>{v}</Text></Text></View>)}
        </View>
        <Text style={s.section}>Earnings</Text>
        <Line k="Monthly salary" v={money(r.monthlyPaise)} />
        <Line k={`Pay for ${r.payableDays} payable days (${money(r.perDayPaise)} a day)`} v={money(r.grossPaise)} />
        {r.extraDayPaise > 0 && <Line k={`Extra days worked (${r.counts.extraDays})`} v={money(r.extraDayPaise)} />}
        {plus.map((a, i) => <Line key={i} k={`${label[a.kind]}: ${a.note}`} v={money(a.amountPaise)} />)}
        {(r.latePenaltyPaise > 0 || minus.length > 0) && <Text style={s.section}>Deductions</Text>}
        {r.latePenaltyPaise > 0 && <Line k={`Late marks (${r.counts.late}, ${r.latePenaltyDays} days)`} v={`- ${money(r.latePenaltyPaise)}`} />}
        {minus.map((a, i) => <Line key={i} k={`${label[a.kind]}: ${a.note}`} v={`- ${money(a.amountPaise)}`} />)}
        <View style={s.net}>
          <Text style={{ fontSize: 12 }}>Net pay</Text>
          <Text style={{ fontSize: 20, fontWeight: 600 }}>{money(r.netPaise)}</Text>
        </View>
        <Text style={[s.muted, { marginTop: 14 }]}>{slip.paidOn ? `Paid on ${formatDate(slip.paidOn)}${slip.paymentMode ? ` by ${slip.paymentMode}` : ""}.` : "Payment pending."} This payslip was generated by computer and needs no signature.</Text>
      </Page>
    </Document>,
  );
}
