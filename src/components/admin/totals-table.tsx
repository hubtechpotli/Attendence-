import { Card } from "@/components/ui/kit";
import type { ItemRow } from "@/server/services/reports";

/** Activity down the side, people across the top: "Instagram posts for Khilona Junction this month by person". */
export function TotalsTable({ items }: { items: ItemRow[] }) {
  const people = [...new Map(items.map((i) => [i.userId, i.person])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const cells = new Map<string, number>();
  const rows = new Map<string, { activity: string; brand: string | null; total: number }>();
  for (const i of items) {
    const k = `${i.activityId}|${i.brandId}`;
    const row = rows.get(k) ?? { activity: i.activity, brand: i.brand, total: 0 };
    row.total += i.quantity;
    rows.set(k, row);
    cells.set(`${k}|${i.userId}`, (cells.get(`${k}|${i.userId}`) ?? 0) + i.quantity);
  }
  const list = [...rows.entries()].sort((a, b) => a[1].activity.localeCompare(b[1].activity) || b[1].total - a[1].total);
  const th = "px-3 py-3 text-right text-[13px] font-medium text-muted whitespace-nowrap";
  return (
    <Card className="overflow-hidden p-2 sm:p-3">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Totals, scrolls sideways">
        <table className="tnum w-full">
          <thead><tr><th scope="col" className="sticky left-0 bg-surface px-3 py-3 text-left text-[13px] font-medium text-muted">Work</th>{people.map(([id, name]) => <th key={id} scope="col" className={th}>{name.split(" ")[0]}</th>)}<th scope="col" className={th}>Total</th></tr></thead>
          <tbody>
            {list.map(([k, r]) => (
              <tr key={k} className="border-t border-line">
                <th scope="row" className="sticky left-0 max-w-44 min-w-36 bg-surface px-3 py-3 text-left font-medium">{r.activity}<span className="block text-[13px] font-normal text-muted">{r.brand ?? "No brand"}</span></th>
                {people.map(([id]) => { const n = cells.get(`${k}|${id}`); return <td key={id} className={n ? "px-3 text-right" : "px-3 text-right text-muted"}>{n ?? "–"}</td>; })}
                <td className="px-3 text-right font-semibold">{r.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
