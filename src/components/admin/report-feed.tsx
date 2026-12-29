"use client";
import { Pencil, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { commentOnReport } from "@/actions/report";
import { Comments, ReportItems } from "@/components/report-view";
import { Button, buttonStyle } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Avatar, Card } from "@/components/ui/kit";
import { formatDate, formatTime } from "@/domain/time";
import { useAct } from "@/lib/use-act";
import type { reportFeed } from "@/server/services/reports";

type Report = Awaited<ReturnType<typeof reportFeed>>["reports"][number];

export function ReportCard({ r, admin }: { r: Report; admin: boolean }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [body, setBody] = useState("");
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <Avatar name={r.person} image={r.image} />
        <div className="min-w-0 flex-1"><p className="truncate font-medium">{r.person}</p><p className="truncate text-[13px] text-muted">{formatDate(r.date, { weekday: "short", day: "numeric", month: "short" })}{r.submittedAt && `, sent ${formatTime(r.submittedAt)}`}</p></div>
        {admin && <Link href={`/admin/reports/${r.userId}/${r.date}`} aria-label={`Edit ${r.person}'s report`} className={buttonStyle({ variant: "ghost", size: "icon" })}><Pencil /></Link>}
      </div>
      <div className="flex-1"><ReportItems items={r.items} notes={r.notes} /></div>
      {r.comments.length > 0 && <Comments list={r.comments} />}
      {admin && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(() => commentOnReport({ reportId: r.id, body }), { success: `${r.person.split(" ")[0]} will see this in their inbox`, onOk: () => { setBody(""); router.refresh(); } }); }}>
          <Input aria-label={`Comment on ${r.person}'s report`} placeholder="Add a comment" maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
          <Button type="submit" size="icon" className="size-12 shrink-0" aria-label="Send comment" busy={busy} disabled={!body.trim()}><Send /></Button>
        </form>
      )}
    </Card>
  );
}
