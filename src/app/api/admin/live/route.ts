import { can } from "@/domain/roles";
import { liveToday } from "@/server/services/stats";
import { getViewer } from "@/server/viewer";

export async function GET() {
  const v = await getViewer();
  if (!v) return Response.json({ error: "Signed out" }, { status: 401 });
  const lead = v.role === "team_lead" && v.teamId;
  if (!can.admin(v) && !lead) return Response.json({ error: "Not allowed" }, { status: 403 });
  return Response.json(await liveToday(can.admin(v) ? null : v.teamId), { headers: { "Cache-Control": "no-store" } });
}
