"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useApp, MIN_DATE, MAX_DATE } from "./AppContext";
import { Avatar, Btn, cx } from "./ui";
import { attentionItems, daysBetween } from "@/lib/calc";
import { fdate } from "@/lib/format";
import Modals from "./Modals";
import Drawers from "./Drawers";
import ChatPanel from "./ChatPanel";

const NAV = [
  { href: "/my-work", label: "My Work", icon: "⌂" },
  { href: "/tracker", label: "Live Sponsor Tracker", icon: "🏆" },
  { href: "/overview", label: "Overview", icon: "📈" },
  { href: "/attention", label: "Needs Attention", icon: "⚠", badge: "attention" },
  { href: "/campaigns", label: "Campaigns", icon: "📣" },
  { href: "/pipeline", label: "Pipeline", icon: "▥" },
  { href: "/brands", label: "Brands", icon: "🏢" },
  { href: "/tasks", label: "Tasks", icon: "☑", badge: "tasks" },
];

export function useAttention() {
  const { snap, db, user } = useApp();
  return useMemo(() => {
    if (!snap || !db || !user) return [];
    const dismissed = new Set(db.dismissed.filter((d) => d.user_id === user.user_id).map((d) => d.item_key));
    return attentionItems(snap).filter((i) => !dismissed.has(i.key));
  }, [snap, db, user]);
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { user, db, snap, chatOpen, toasts, loading } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  if (!user) return <div className="p-10"><div className="skeleton h-10 w-64" /></div>;
  return (
    <div className="min-h-screen flex flex-col">
      <TopBar />
      <div className="flex flex-1 min-h-0">
        <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />
        <main className={cx("flex-1 min-w-0 px-6 py-5 transition-all", chatOpen && "xl:mr-[400px]")}>
          {loading || !db || !snap ? <div className="space-y-4"><div className="skeleton h-8 w-72" /><div className="grid grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24" />)}</div><div className="skeleton h-72" /></div> : children}
        </main>
      </div>
      {db && snap && <><Modals /><Drawers /><ChatPanel /></>}
      <div className="fixed bottom-4 left-4 z-[60] space-y-2">{toasts.map((t) => <div key={t.id} className={cx("slide-in px-4 py-2 rounded-lg shadow-lg text-sm text-white", t.tone === "ok" ? "bg-gray-900" : "bg-red-600")}>{t.text}</div>)}</div>
    </div>
  );
}

function TopBar() {
  const { user, asOf, setAsOf, href, openModal, chatOpen, setChatOpen, snap, db, isLead, toast, refresh, openDrawer } = useApp();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const fest = snap?.kpis.days_to_fest ?? 0;
  const myId = user?.owner_id;
  const bellItems = useMemo(() => {
    if (!snap || !db) return [];
    const out: { text: string; go: () => void; tone: string }[] = [];
    for (const t of db.tasks.filter((t) => t.status !== "Done" && t.due_date && t.due_date <= asOf && (isLead ? true : t.owner_id === myId)))
      out.push({ text: `${t.due_date! < asOf ? "Overdue" : "Due today"}: ${t.title}`, tone: t.due_date! < asOf ? "text-red-600" : "text-amber-700", go: () => openDrawer({ type: "task", id: t.task_id }) });
    for (const f of snap.followUps.filter((f) => f.next_contact_date <= asOf && (isLead || f.interaction.owner_id === myId)))
      out.push({ text: `Follow-up ${f.next_contact_date < asOf ? "overdue" : "due today"}: ${db.brands.find((b) => b.brand_id === f.interaction.brand_id)?.brand_name}`, tone: "text-amber-700", go: () => router.push(href(`/brands/${f.interaction.brand_id}`)) });
    return out;
  }, [snap, db, asOf, isLead, myId, openDrawer, router, href]);

  const logout = async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; };
  const reset = async () => {
    if (!confirm("Reset to original data? This deletes every record entered in the app (interactions, tasks, deal changes, decisions) and restores the dataset.")) return;
    const r = await fetch("/api/reset", { method: "POST" });
    if (r.ok) { await refresh(); toast("Data reset to original dataset."); } else toast("Reset failed", "err");
    setMenu(false);
  };

  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center gap-3 px-4 sticky top-0 z-30">
      <Link href={href("/my-work")} className="flex items-center gap-2 font-semibold text-gray-900 whitespace-nowrap"><span className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-sm">CF</span><span className="hidden lg:inline">CampusFest Growth Center</span></Link>
      <span className={cx("text-xs px-2 py-1 rounded-full border whitespace-nowrap", fest > 0 ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-gray-100 border-gray-200 text-gray-600")} title="CampusFest 2025: 12–13 Apr 2025">{fest > 0 ? `Fest in ${fest} day${fest === 1 ? "" : "s"}` : fest === 0 || fest === -1 ? "Fest is on" : "Fest ended"}</span>
      <div className="flex items-center gap-2 mx-auto">
        <input type="date" value={asOf} min={MIN_DATE} max={MAX_DATE} onChange={(e) => e.target.value && setAsOf(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-sm" title="As-of date: every number is computed as of the end of this day (IST)" />
        <Btn size="sm" onClick={() => setAsOf(MAX_DATE)} title="Latest date in the data (20 Apr 2025)">Today</Btn>
        <span className="text-xs text-gray-500 hidden xl:inline">Data as of {fdate(asOf)}, end of day IST</span>
      </div>
      <GlobalSearch />
      <Btn variant="primary" size="sm" onClick={() => openModal({ type: "log" })}>+ Log interaction</Btn>
      <Btn size="sm" onClick={() => openModal({ type: "task" })}>+ Task</Btn>
      <div className="relative">
        <button onClick={() => setBell(!bell)} className="relative px-2 py-1 rounded hover:bg-gray-100" title="Overdue tasks and follow-ups due">🔔{bellItems.length > 0 && <span className="absolute -top-0.5 -right-0.5 bg-red-600 text-white text-[10px] rounded-full min-w-4 h-4 px-1 flex items-center justify-center">{bellItems.length}</span>}</button>
        {bell && <div className="absolute right-0 mt-2 w-80 bg-white border rounded-lg shadow-lg z-40 max-h-96 overflow-y-auto" onMouseLeave={() => setBell(false)}>{bellItems.length ? bellItems.map((b, i) => <button key={i} onClick={() => { b.go(); setBell(false); }} className={cx("block w-full text-left px-3 py-2 text-sm hover:bg-gray-50 border-b", b.tone)}>{b.text}</button>) : <div className="p-4 text-sm text-gray-500">Nothing overdue or due today.</div>}</div>}
      </div>
      <Btn size="sm" variant={chatOpen ? "primary" : "default"} onClick={() => setChatOpen(!chatOpen)}>✦ Ask AI</Btn>
      <div className="relative">
        <button onClick={() => setMenu(!menu)} className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-gray-100"><Avatar name={user!.name} size={26} /><span className="text-left hidden md:block leading-tight"><span className="block text-sm font-medium">{user!.name}</span><span className="block text-[11px] text-gray-500 capitalize">{user!.role}</span></span></button>
        {menu && (
          <div className="absolute right-0 mt-2 w-56 bg-white border rounded-lg shadow-lg z-40 py-1 text-sm" onMouseLeave={() => setMenu(false)}>
            <div className="px-3 py-2 text-xs text-gray-500 border-b">{user!.email}<br />{user!.owner_id ? `Team id ${user!.owner_id}` : "Lead account (not in dataset)"}</div>
            <button onClick={logout} className="block w-full text-left px-3 py-2 hover:bg-gray-50">Switch user (demo)</button>
            {isLead && <button onClick={() => { openModal({ type: "settings" }); setMenu(false); }} className="block w-full text-left px-3 py-2 hover:bg-gray-50">Attention thresholds</button>}
            {isLead && <button onClick={reset} className="block w-full text-left px-3 py-2 hover:bg-gray-50 text-red-600">Reset to original data</button>}
            <button onClick={logout} className="block w-full text-left px-3 py-2 hover:bg-gray-50">Log out</button>
          </div>
        )}
      </div>
    </header>
  );
}

function GlobalSearch() {
  const { db, href, openDrawer } = useApp();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, []);
  const n = q.trim().toLowerCase();
  const res = useMemo(() => {
    if (!db || n.length < 2) return null;
    const m = (s: string) => s.toLowerCase().includes(n);
    return {
      Brands: db.brands.filter((b) => m(b.brand_name)).slice(0, 6).map((b) => ({ label: b.brand_name, sub: b.industry, go: () => router.push(href(`/brands/${b.brand_id}`)) })),
      Contacts: db.contacts.filter((c) => m(c.contact_name)).slice(0, 6).map((c) => ({ label: c.contact_name, sub: db.brands.find((b) => b.brand_id === c.brand_id)?.brand_name ?? "", go: () => openDrawer({ type: "contact", id: c.contact_id }) })),
      Deals: db.opportunities.filter((o) => m(o.opportunity_name)).slice(0, 6).map((o) => ({ label: o.opportunity_name, sub: o.opportunity_id, go: () => router.push(href(`/deals/${o.opportunity_id}`)) })),
      Campaigns: db.campaigns.filter((c) => m(c.campaign_name) || m(c.channel)).map((c) => ({ label: c.campaign_name, sub: c.channel, go: () => router.push(href(`/campaigns/${c.sponsor_campaign_id}`)) })),
    };
  }, [db, n, router, href, openDrawer]);
  return (
    <div className="relative hidden md:block" ref={ref}>
      <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder="Search brands, contacts, deals, campaigns" className="border border-gray-300 rounded-lg px-2.5 py-1 text-sm w-64" />
      {open && res && (
        <div className="absolute right-0 mt-1 w-80 bg-white border rounded-lg shadow-lg z-40 max-h-96 overflow-y-auto text-sm">
          {Object.entries(res).every(([, v]) => !v.length) && <div className="p-3 text-gray-500">No matches.</div>}
          {Object.entries(res).filter(([, v]) => v.length).map(([k, v]) => (
            <div key={k}><div className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide text-gray-400">{k}</div>
              {v.map((r, i) => <button key={i} onClick={() => { r.go(); setOpen(false); setQ(""); }} className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50">{r.label} <span className="text-gray-400 text-xs">{r.sub}</span></button>)}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function Sidebar({ collapsed, setCollapsed }: { collapsed: boolean; setCollapsed: (b: boolean) => void }) {
  const pathname = usePathname();
  const { href, db, user, openModal, asOf } = useApp();
  const attention = useAttention();
  const myOpen = db?.tasks.filter((t) => t.status !== "Done" && (user?.role === "lead" || t.owner_id === user?.owner_id)).length ?? 0;
  void daysBetween; void asOf;
  return (
    <aside className={cx("bg-white border-r border-gray-200 flex flex-col sticky top-14 h-[calc(100vh-56px)] transition-all shrink-0", collapsed ? "w-14" : "w-60")}>
      <nav className="flex-1 py-3 space-y-0.5 px-2">
        {NAV.map((n) => {
          const active = pathname === n.href || pathname.startsWith(n.href + "/") || (n.href === "/campaigns" && pathname.startsWith("/campaigns")) || (n.href === "/pipeline" && pathname.startsWith("/deals")) ;
          const badge = n.badge === "attention" ? attention.length : n.badge === "tasks" ? myOpen : 0;
          return (
            <Link key={n.href} href={href(n.href)} title={n.label} className={cx("flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm", active ? "bg-indigo-50 text-indigo-700 font-medium" : "text-gray-700 hover:bg-gray-50")}>
              <span className="w-5 text-center">{n.icon}</span>
              {!collapsed && <span className="flex-1">{n.label}</span>}
              {!collapsed && badge > 0 && <span className={cx("text-[11px] rounded-full px-1.5 min-w-5 text-center", n.badge === "attention" ? "bg-red-600 text-white" : "bg-gray-200 text-gray-700")}>{badge}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="px-3 py-3 border-t text-xs space-y-2">
        {!collapsed && <button onClick={() => openModal({ type: "datanotes" })} className="text-indigo-700 hover:underline">Data notes</button>}
        {!collapsed && <div className="text-gray-400 leading-snug">Source: Sponsor Dataset, CampusFest 2025 (fictional)</div>}
        <button onClick={() => setCollapsed(!collapsed)} className="text-gray-400 hover:text-gray-700">{collapsed ? "»" : "« Collapse"}</button>
      </div>
    </aside>
  );
}
