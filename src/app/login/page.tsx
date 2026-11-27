"use client";
import { useState } from "react";

const DEMO = [
  { name: "Riya Kapoor", email: "riya@campusfest.in", role: "Member" },
  { name: "Kabir Shah", email: "kabir@campusfest.in", role: "Member" },
  { name: "Meera Iyer", email: "meera@campusfest.in", role: "Member" },
  { name: "Nisha Rao", email: "nisha@campusfest.in", role: "Member" },
  { name: "Team Lead", email: "lead@campusfest.in", role: "Lead" },
];

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    setBusy(false);
    if (!r.ok) { setErr("Email or password is incorrect"); return; }
    window.location.href = "/my-work";
  };
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 gap-4">
      <form onSubmit={submit} className="bg-white rounded-2xl border border-gray-200 shadow-sm w-full max-w-[400px] p-7">
        <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-semibold mb-3">CF</div>
        <h1 className="text-xl font-semibold">CampusFest Growth Center</h1>
        <p className="text-sm text-gray-500 mb-5">Sponsorship team workspace</p>
        <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-3" />
        <label className="block text-xs font-medium text-gray-600 mb-1">Password</label>
        <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
        {err && <div className="text-xs text-red-600 mt-1">{err}</div>}
        <button disabled={busy} className="mt-5 w-full bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-60">{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <div className="bg-white rounded-2xl border border-gray-200 w-full max-w-[400px] p-4">
        <div className="text-xs font-semibold text-gray-500 mb-2">Demo accounts (password: campusfest)</div>
        <div className="grid grid-cols-2 gap-2">
          {DEMO.map((d) => (
            <button key={d.email} type="button" onClick={() => { setEmail(d.email); setPassword("campusfest"); setErr(""); }} className="text-left border border-gray-200 rounded-lg px-3 py-2 hover:bg-indigo-50 hover:border-indigo-300">
              <div className="text-sm font-medium">{d.name}</div><div className="text-[11px] text-gray-500">{d.role}</div>
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-gray-400">Fictional data: CampusFest 2025 Sponsor Dataset</p>
    </div>
  );
}
