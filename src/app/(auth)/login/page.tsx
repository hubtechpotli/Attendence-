import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer, homePathFor } from "@/server/viewer";
import { LoginForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ ended?: string; reset?: string }> }) {
  const v = await getViewer();
  if (v) redirect(homePathFor(v));
  const q = await searchParams;
  return <LoginForm notice={q.ended ? "You have been signed out. Sign in to continue." : q.reset ? "Your password is saved. Sign in with it now." : null} />;
}
