import { Skeleton } from "@/components/ui/kit";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      <Skeleton className="h-12 w-56 rounded-2xl" />
      <Skeleton className="h-72" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      <Skeleton className="h-48" />
    </div>
  );
}
