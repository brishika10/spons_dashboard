import { currentUser } from "@/lib/auth";
import { loadDB, getVersion } from "@/lib/db";
export const dynamic = "force-dynamic";
// Returns the full working dataset; pages compute metrics with the shared calc layer (src/lib/calc.ts).
export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Not signed in" }, { status: 401 });
  const [db, version] = await Promise.all([loadDB(), getVersion()]);
  return Response.json({ db, version });
}
