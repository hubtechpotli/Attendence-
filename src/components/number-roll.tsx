"use client";
import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/** Counts from the old value to the new one. The first render shows the value as is. */
export function NumberRoll({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (last.current === value) return;
    const c = animate(last.current, value, { duration: reduced ? 0 : 0.25, ease: "easeOut", onUpdate: (v) => setShown(Math.round(v)) });
    last.current = value;
    return () => c.stop();
  }, [value, reduced]);
  return <span className="tnum">{shown}</span>;
}
