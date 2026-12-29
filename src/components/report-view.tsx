import { ExternalLink, ImageIcon } from "lucide-react";
import { BrandDot } from "@/components/ui/kit";
import { formatDateTime } from "@/domain/time";

export interface ReportViewItem { brand: string | null; brandColor: string | null; activity: string; quantity: number; note: string; proofUrl: string | null; proofFileId: string | null }

/** Read-only report body, grouped by brand. Used by employees, leads and admins. */
export function ReportItems({ items, notes, noBrand = "No brand" }: { items: ReportViewItem[]; notes: string; noBrand?: string }) {
  const brands = [...new Set(items.map((i) => i.brand))];
  return (
    <div className="space-y-4">
      {brands.map((b) => {
        const mine = items.filter((i) => i.brand === b);
        return (
          <section key={b ?? "none"}>
            <h3 className="mb-1 flex items-center gap-2 text-sm font-medium text-muted"><BrandDot color={mine[0].brandColor} /> {b ?? noBrand}</h3>
            <ul>
              {mine.map((i, n) => (
                <li key={n} className="flex items-baseline gap-3 py-1">
                  <span className="tnum min-w-8 text-lg font-semibold">{i.quantity}</span>
                  <span className="min-w-0 flex-1">
                    {i.activity}
                    {i.note && <span className="block text-[13px] text-muted">{i.note}</span>}
                    {(i.proofUrl || i.proofFileId) && (
                      <span className="flex flex-wrap gap-x-4 text-[13px]">
                        {i.proofUrl && <a href={i.proofUrl} target="_blank" rel="noopener noreferrer nofollow" className="-my-1 inline-flex min-h-11 items-center gap-1 underline underline-offset-4"><ExternalLink className="size-3.5" /> Link</a>}
                        {i.proofFileId && <a href={`/api/files/${i.proofFileId}`} target="_blank" className="inline-flex min-h-8 items-center gap-1 underline underline-offset-4"><ImageIcon className="size-3.5" /> Screenshot</a>}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {notes && <p className="whitespace-pre-line text-muted">{notes}</p>}
    </div>
  );
}

export function Comments({ list }: { list: { id: string; author: string; body: string; createdAt: Date }[] }) {
  return (
    <ul className="space-y-2">
      {list.map((c) => (
        <li key={c.id} className="rounded-[18px] bg-surface-2 px-4 py-3">
          <p className="text-[13px] text-muted">{c.author}, {formatDateTime(c.createdAt)}</p>
          <p className="whitespace-pre-line">{c.body}</p>
        </li>
      ))}
    </ul>
  );
}
