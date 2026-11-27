import crypto from "crypto";
import { cookies } from "next/headers";
import { query } from "./db";
import type { User } from "./types";

const COOKIE = "cf_session";
const secret = () => process.env.AUTH_SECRET || "dev-secret-change-me";
const sign = (v: string) => crypto.createHmac("sha256", secret()).update(v).digest("hex").slice(0, 32);

export async function login(email: string, password: string): Promise<User | null> {
  const rows = await query(`select user_id,email,name,role,owner_id,password from users where lower(email)=lower($1)`, [email.trim()]);
  const u = rows[0];
  if (!u || u.password !== password) return null;
  (await cookies()).set(COOKIE, `${u.user_id}.${sign(String(u.user_id))}`, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 14 });
  return { user_id: String(u.user_id), email: String(u.email), name: String(u.name), role: u.role as User["role"], owner_id: (u.owner_id as string) ?? null };
}

export async function logout() { (await cookies()).delete(COOKIE); }

export async function currentUser(): Promise<User | null> {
  // No login screen: anyone without a valid session is the default lead account (Devansh Agrawal).
  const v = (await cookies()).get(COOKIE)?.value;
  const [cid, sig] = (v ?? "").split(".");
  const id = cid && sign(cid) === sig ? cid : "U00";
  const rows = await query(`select user_id,email,name,role,owner_id from users where user_id=$1`, [id]);
  return (rows[0] as unknown as User) ?? null;
}
