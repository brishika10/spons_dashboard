import { currentUser } from "@/lib/auth";
import { resetToOriginal } from "@/lib/db";
export async function POST() {
  const user = await currentUser();
  if (user?.role !== "lead") return Response.json({ error: "Only the lead can reset data" }, { status: 403 });
  await resetToOriginal();
  return Response.json({ ok: true });
}
