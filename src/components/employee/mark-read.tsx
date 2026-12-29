"use client";
import { useEffect } from "react";
import { markInboxRead } from "@/actions/account";

/** Marks everything read when the person leaves, so "New" stays put while they are reading. */
export function MarkRead() {
  useEffect(() => {
    let done = false;
    const send = () => { if (!done) { done = true; markInboxRead().catch(() => {}); } };
    const id = setTimeout(send, 4000);
    return () => { clearTimeout(id); send(); };
  }, []);
  return null;
}
