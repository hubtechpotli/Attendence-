"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonStyle } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { formatDate } from "@/domain/time";
import { DayEditor, type EditDay } from "./day-editor";

export function EditDayButtons({ day, reportable }: { day: EditDay; reportable: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      <Sheet open={open} onOpenChange={setOpen} title={day.name} description={formatDate(day.date, { weekday: "long", day: "numeric", month: "long" })} trigger={<Button variant="soft">Change attendance</Button>}><DayEditor key={day.status} day={day} onDone={() => setOpen(false)} /></Sheet>
      {reportable && <Link className={buttonStyle({ variant: "soft" })} href={`/admin/reports/${day.userId}/${day.date}`}>Edit report</Link>}
    </div>
  );
}
