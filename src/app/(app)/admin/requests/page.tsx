import type { Metadata } from "next";
import { RequestQueue } from "@/components/admin/request-queue";
import { UrlTabs } from "@/components/filters";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { requestRows } from "@/server/requests";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Requests" };

export default async function RequestsPage({ searchParams }: { searchParams: Search }) {
  const v = await requireAdmin();
  const done = (await readParams(searchParams, clock())).get("tab") === "done";
  const rows = await requestRows(v, done);
  return (
    <>
      <PageHeader title="Requests" hint="Leave and missed check-ins."><UrlTabs label="Requests" param="tab" value={done ? "done" : "pending"} tabs={[{ value: "pending", label: "Waiting", count: done ? undefined : rows.length }, { value: "done", label: "Decided" }]} /></PageHeader>
      {rows.length ? <RequestQueue key={String(done)} rows={rows} done={done} canRevoke /> : <Card><EmptyState title={done ? "Nothing decided yet" : "You are all caught up"}>{done ? "Approved and rejected requests are kept here." : "New leave and missed check-in requests land here, and in your inbox."}</EmptyState></Card>}
    </>
  );
}
