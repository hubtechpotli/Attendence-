import Link from "next/link";
import { buttonStyle } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/kit";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="card w-full max-w-md">
        <EmptyState title="This page does not exist" action={<Link href="/" className={buttonStyle()}>Go home</Link>}>The link may be old, or the item was removed.</EmptyState>
      </div>
    </main>
  );
}
