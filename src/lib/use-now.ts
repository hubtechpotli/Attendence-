"use client";
import { useEffect, useState } from "react";

/** Ticks from the server's time, so a wrong phone clock never shows a wrong countdown. */
export function useNow(serverNow: string, everyMs = 1000): Date {
  const [now, setNow] = useState(() => new Date(serverNow));
  useEffect(() => {
    const offset = Date.parse(serverNow) - performance.now();
    const update = () => setNow(new Date(offset + performance.now()));
    const id = setInterval(update, everyMs);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, [serverNow, everyMs]);
  return now;
}
