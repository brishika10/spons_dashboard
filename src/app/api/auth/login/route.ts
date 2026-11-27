import { login } from "@/lib/auth";
export async function POST(req: Request) {
  const { email, password } = await req.json();
  const u = await login(String(email ?? ""), String(password ?? ""));
  if (!u) return Response.json({ error: "Email or password is incorrect" }, { status: 401 });
  return Response.json({ user: u });
}
