import { asc, desc, eq, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import { AnnounceForm } from "@/components/admin/announce-form";
import { Card, CardTitle, EmptyState, PageHeader, Pill } from "@/components/ui/kit";
import { db } from "@/db";
import { announcements, teams, users } from "@/db/schema";
import { formatDateTime } from "@/domain/time";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  await requireAdmin();
  const [rows, list] = await Promise.all([
    db.select({ id: announcements.id, title: announcements.title, body: announcements.body, at: announcements.createdAt, author: users.name, team: teams.name }).from(announcements).innerJoin(users, eq(users.id, announcements.authorId)).leftJoin(teams, eq(teams.id, announcements.teamId)).orderBy(desc(announcements.createdAt)).limit(50),
    db.select({ id: teams.id, name: teams.name }).from(teams).where(isNull(teams.archivedAt)).orderBy(asc(teams.sortOrder)),
  ]);
  return (
    <>
      <PageHeader title="Announcements" />
      <div className="grid items-start gap-3 lg:grid-cols-[1fr_1.2fr]">
        <Card><CardTitle>New announcement</CardTitle><AnnounceForm teams={list} /></Card>
        <Card>
          <CardTitle>Posted</CardTitle>
          {!rows.length && <EmptyState title="Nothing posted yet">What you post shows on everyone&apos;s Home and in their inbox.</EmptyState>}
          <ul className="divide-y divide-line">{rows.map((r) => <li key={r.id} className="py-4 first:pt-0 last:pb-0"><div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{r.title}</h3><Pill>{r.team ?? "Everyone"}</Pill></div><p className="mt-1 whitespace-pre-line text-muted">{r.body}</p><p className="mt-2 text-[13px] text-muted">{r.author}, {formatDateTime(r.at)}</p></li>)}</ul>
        </Card>
      </div>
    </>
  );
}
