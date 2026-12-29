import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "./form";

export const metadata: Metadata = { title: "Set your password", referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string; welcome?: string }> }) {
  const { token, welcome } = await searchParams;
  if (!token)
    return (
      <div className="mx-auto w-full max-w-sm">
        <h1 className="text-[28px] leading-tight">This link is incomplete</h1>
        <p className="mt-2 text-muted">Open the link from your email again, or <Link href="/forgot" className="text-ink underline underline-offset-4">ask for a new one</Link>.</p>
      </div>
    );
  return <ResetForm token={token} welcome={!!welcome} />;
}
