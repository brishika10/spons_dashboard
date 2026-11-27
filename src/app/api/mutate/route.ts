import { currentUser } from "@/lib/auth";
import { mutate, MutationError } from "@/lib/mutations";
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  const { action, payload, asOf } = await req.json();
  try {
    const result = await mutate(user, String(action), payload ?? {}, String(asOf ?? "2025-04-11"));
    return Response.json({ ok: true, result });
  } catch (e) {
    const status = e instanceof MutationError ? e.status : 500;
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status });
  }
}
