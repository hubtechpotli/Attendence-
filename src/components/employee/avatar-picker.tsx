"use client";
import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { Avatar } from "@/components/ui/kit";
import { uploadPhoto } from "@/lib/image";
import { useAct } from "@/lib/use-act";

export function AvatarPicker({ name, image }: { name: string; image: string | null }) {
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { act, busy } = useAct();
  return (
    <button type="button" onClick={() => ref.current?.click()} disabled={busy} aria-label="Change your photo" className="press relative shrink-0 rounded-full">
      <Avatar name={name} image={image} size={76} className={busy ? "animate-shimmer" : undefined} />
      <span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border-2 border-surface bg-primary text-on-primary"><Camera className="size-4" /></span>
      <input ref={ref} type="file" accept="image/*" className="hidden" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) act(() => uploadPhoto(f, "avatar"), { success: "Photo updated", onOk: () => router.refresh() }); }} />
    </button>
  );
}
