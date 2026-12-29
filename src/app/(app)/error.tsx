"use client";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/kit";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card>
      <EmptyState title="This page could not load" action={<Button onClick={reset}>Try again</Button>}>
        Your data is safe. Check your connection, then try again.{error.digest && <span className="mt-1 block text-[13px]">Reference {error.digest}</span>}
      </EmptyState>
    </Card>
  );
}
