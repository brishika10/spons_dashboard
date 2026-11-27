"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import useSWR from "swr";
import type { DB, User } from "@/lib/types";
import { snapshot, type Snapshot } from "@/lib/calc";

export const DEFAULT_ASOF = "2025-04-11";
export const MIN_DATE = "2025-01-15";
export const MAX_DATE = "2025-04-20";

export type ModalState =
  | { type: "log"; prefill?: Record<string, unknown> }
  | { type: "task"; prefill?: Record<string, unknown>; task_id?: string }
  | { type: "deal"; prefill?: Record<string, unknown>; opportunity_id?: string }
  | { type: "campaign"; sponsor_campaign_id?: string; tab?: "details" | "decision" }
  | { type: "brand" }
  | { type: "contact_add"; brand_id: string }
  | { type: "status"; brand_id: string; status?: string }
  | { type: "move"; opportunity_id: string; to: string }
  | { type: "dismiss"; item_key: string }
  | { type: "reassign"; owner_id: string }
  | { type: "settings" }
  | { type: "datanotes" }
  | { type: "qualify_prompt"; brand_id: string; brand_name: string };
export type DrawerState = { type: "contact"; id: string } | { type: "task"; id: string } | null;
interface Toast { id: number; text: string; tone: "ok" | "err" }

interface Ctx {
  user: User | null; db: DB | null; snap: Snapshot | null; asOf: string; loading: boolean;
  setAsOf: (d: string) => void; href: (p: string) => string;
  act: (action: string, payload: Record<string, unknown>, opts?: { toast?: string | false }) => Promise<Record<string, unknown> | null>;
  refresh: () => Promise<void>;
  modal: ModalState | null; openModal: (m: ModalState) => void; closeModal: () => void;
  drawer: DrawerState; openDrawer: (d: DrawerState) => void;
  chatOpen: boolean; setChatOpen: (b: boolean) => void; askAI: (prompt: string) => void; pendingPrompt: string | null; clearPending: () => void;
  toast: (text: string, tone?: "ok" | "err") => void; toasts: Toast[];
  viewing: string; setViewing: (v: string) => void; // lead's "Viewing" selector on My Work ("" = all team)
  myOwner: string | null; // owner whose personal items to show (member = self, lead = viewing)
  pageContext: string; setPageContext: (s: string) => void;
  canEditDeal: (owner_id: string) => boolean; isLead: boolean;
  version: number;
}
const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(AppCtx); if (!c) throw new Error("useApp outside provider"); return c; };

const fetcher = (u: string) => fetch(u).then(async (r) => { if (r.status === 401) { window.location.href = "/login"; throw new Error("auth"); } return r.json(); });

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("asof");
  const asOf = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw >= MIN_DATE && raw <= MAX_DATE ? raw : DEFAULT_ASOF;

  const { data: me } = useSWR<{ user: User | null }>("/api/auth/me", fetcher);
  const { data, mutate: mutateData, isLoading } = useSWR<{ db: DB; version: number }>(me?.user ? "/api/data" : null, fetcher, { revalidateOnFocus: true });
  const db = data?.db ?? null;
  const version = data?.version ?? 0;
  useEffect(() => { if (me && !me.user) router.replace("/login"); }, [me, router]);

  // live updates: poll a cheap version counter; refetch data only when something changed (any user, any tab)
  const verRef = useRef(version); verRef.current = version;
  useEffect(() => {
    if (!me?.user) return;
    const t = setInterval(async () => {
      try { const v = (await (await fetch("/api/version")).json()).version; if (v !== verRef.current) mutateData(); } catch {}
    }, 4000);
    return () => clearInterval(t);
  }, [me?.user, mutateData]);

  const snap = useMemo(() => (db ? snapshot(db, asOf) : null), [db, asOf]);

  const href = useCallback((p: string) => {
    if (/^https?:/.test(p)) return p;
    const [path, qs] = p.split("?");
    const sp = new URLSearchParams(qs ?? "");
    if (!sp.has("asof") && asOf !== DEFAULT_ASOF) sp.set("asof", asOf);
    const s = sp.toString();
    return s ? `${path}?${s}` : path;
  }, [asOf]);
  const setAsOf = useCallback((d: string) => {
    const sp = new URLSearchParams(params.toString());
    if (d === DEFAULT_ASOF) sp.delete("asof"); else sp.set("asof", d);
    router.replace(`${pathname}${sp.toString() ? "?" + sp.toString() : ""}`);
  }, [params, pathname, router]);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const toast = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "err" ? 5000 : 2800);
  }, []);

  const act = useCallback(async (action: string, payload: Record<string, unknown>, opts: { toast?: string | false } = {}) => {
    const r = await fetch("/api/mutate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, payload, asOf }) });
    const j = await r.json();
    if (!r.ok) { toast(j.error ?? "Save failed", "err"); return null; }
    await mutateData();
    if (opts.toast !== false) toast(opts.toast ?? "Saved. Metrics updated.");
    return j.result ?? {};
  }, [asOf, mutateData, toast]);

  const [modal, setModal] = useState<ModalState | null>(null);
  const [drawer, setDrawer] = useState<DrawerState>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [pendingPrompt, setPending] = useState<string | null>(null);
  const askAI = useCallback((p: string) => { setChatOpen(true); setPending(p); }, []);
  const [viewing, setViewing] = useState("");
  const [pageContext, setPageContext] = useState("");

  const user = me?.user ?? null;
  const isLead = user?.role === "lead";
  const myOwner = isLead ? viewing || null : user?.owner_id ?? null;

  const value: Ctx = {
    user, db, snap, asOf, loading: isLoading || !db, setAsOf, href, act, refresh: async () => { await mutateData(); },
    modal, openModal: setModal, closeModal: () => setModal(null), drawer, openDrawer: setDrawer,
    chatOpen, setChatOpen, askAI, pendingPrompt, clearPending: () => setPending(null),
    toast, toasts, viewing, setViewing, myOwner, pageContext, setPageContext,
    canEditDeal: (o) => isLead || o === user?.owner_id, isLead, version,
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
