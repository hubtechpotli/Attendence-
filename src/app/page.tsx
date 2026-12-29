import { redirect } from "next/navigation";
import { getViewer, homePathFor } from "@/server/viewer";

export default async function Index() {
  const v = await getViewer();
  redirect(v ? homePathFor(v) : "/login");
}
