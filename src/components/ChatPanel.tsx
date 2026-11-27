"use client";
import React, { useEffect, useRef, useState } from "react";
import { marked } from "marked";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "./AppContext";
import { MessageCircle, X } from "lucide-react";
import { Btn, Chip, cx } from "./ui";
import { fdate } from "@/lib/format";
import type { Draft } from "@/lib/chatTools";

interface Msg { role: "user" | "assistant"; content: string; drafts?: (Draft & { state?: "pending" | "saved" | "cancelled"; link?: string })[]; evidence?: string[]; asOf?: string }

export const ASSISTANT_NAME = "Scout";

const DEFAULT_CHIPS = ["Are we on track?", "Which campaign is weakest and why?", "What should I do today?", "Which deals are stalled?"];
function chipsFor(path: string): string[] {
  if (path.startsWith("/campaigns/")) return ["How is this campaign performing and what should we do?", "Compare it with the team average", "Which of its deals are stalled?"];
  if (path.startsWith("/campaigns")) return ["Which campaign is weakest and why?", "Where should we put effort?", "Which campaigns should we scale?"];
  if (path.startsWith("/deals/")) return ["What is the status of this deal and what next?", "Draft a follow-up task for this deal"];
  if (path.startsWith("/brands/")) return ["Summarise this brand's history", "What should we do next with this brand?"];
  if (path.startsWith("/pipeline")) return ["Which deals are stalled?", "What is in negotiation?", "Projected confirmations vs goal?"];
  if (path.startsWith("/attention")) return ["What should we focus on first and why?", "Who is overloaded?"];
  if (path.startsWith("/tasks")) return ["What tasks are overdue?", "What should I do today?"];
  if (path.startsWith("/overview")) return ["Are we on track?", "How many sponsors now?", "How much cash have we actually received?"];
  return DEFAULT_CHIPS;
}

export default function ChatPanel() {
  const { chatOpen, setChatOpen, asOf, user, pendingPrompt, clearPending, act, openModal, href, pageContext } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const storeKey = `cf_chat_${user?.user_id}`;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { try { const s = sessionStorage.getItem(storeKey); if (s) setMsgs(JSON.parse(s)); } catch {} }, [storeKey]);
  useEffect(() => { try { sessionStorage.setItem(storeKey, JSON.stringify(msgs.slice(-40))); } catch {} endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, storeKey]);

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs(next); setInput(""); setBusy(true);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ asOf, page: pageContext || pathname, messages: next.map((m) => ({ role: m.role, content: m.content + (m.drafts?.length ? `\n[Action cards: ${m.drafts.map((d) => `${d.kind} ${d.state ?? "pending"}`).join("; ")}]` : "") })) }) });
      const j = await r.json();
      setMsgs([...next, { role: "assistant", content: j.reply ?? j.error ?? "No answer", drafts: (j.drafts ?? []).map((d: Draft) => ({ ...d, state: "pending" })), evidence: j.evidence, asOf }]);
    } catch {
      setMsgs([...next, { role: "assistant", content: "Network error talking to the AI service." }]);
    }
    setBusy(false);
  };
  useEffect(() => { if (pendingPrompt && chatOpen) { send(pendingPrompt); clearPending(); } }, [pendingPrompt, chatOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const setDraft = (mi: number, di: number, patch: Partial<Msg["drafts"] extends (infer D)[] | undefined ? D : never>) => setMsgs((ms) => ms.map((m, i) => (i !== mi ? m : { ...m, drafts: m.drafts?.map((d, j) => (j === di ? { ...d, ...patch } : d)) })));
  const confirmDraft = async (mi: number, di: number, d: Draft) => {
    const r = await act(d.action, d.payload, { toast: `${d.kind} saved. Metrics updated.` });
    if (!r) return;
    const link = r.task_id ? `/tasks?task=${r.task_id}` : r.interaction_id ? `/brands/${d.payload.brand_id}` : d.action === "update_deal" ? `/deals/${d.payload.opportunity_id}` : d.action === "record_decision" ? `/campaigns/${d.payload.sponsor_campaign_id}` : undefined;
    setDraft(mi, di, { state: "saved", link });
  };
  const editDraft = (d: Draft) => {
    if (d.action === "create_task") openModal({ type: "task", prefill: d.payload });
    else if (d.action === "log_interaction") openModal({ type: "log", prefill: d.payload });
    else if (d.action === "update_deal") openModal({ type: "deal", opportunity_id: String(d.payload.opportunity_id) });
    else if (d.action === "record_decision") openModal({ type: "campaign", sponsor_campaign_id: String(d.payload.sponsor_campaign_id), tab: "decision" });
  };
  const onMdClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    if (a && a.getAttribute("href")?.startsWith("/")) { e.preventDefault(); router.push(href(a.getAttribute("href")!)); }
  };

  // Floating launcher, bottom-right on every page.
  if (!chatOpen) return (
    <button onClick={() => setChatOpen(true)} className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white pl-4 pr-5 py-3 shadow-lg transition" title={`Ask ${ASSISTANT_NAME} about your data`}>
      <MessageCircle size={20} strokeWidth={2} /><span className="text-sm font-medium">Ask {ASSISTANT_NAME}</span>
    </button>
  );
  const chips = chipsFor(pathname);
  return (
    <aside className="fixed bottom-5 right-5 z-40 w-[calc(100vw-40px)] sm:w-[400px] h-[min(640px,calc(100vh-100px))] bg-white border border-gray-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b">
        <div className="flex items-center justify-between"><h2 className="font-semibold">{ASSISTANT_NAME}</h2><div className="flex gap-1"><Btn size="sm" variant="ghost" onClick={() => setMsgs([])}>New chat</Btn><button onClick={() => setChatOpen(false)} className="p-1 rounded hover:bg-gray-100 text-gray-500" title="Minimise"><X size={18} /></button></div></div>
        <div className="flex flex-wrap gap-1 mt-1"><Chip color="indigo">Data as of {fdate(asOf)}</Chip>{(pageContext || pathname) && <Chip>Viewing: {pageContext || pathname}</Chip>}</div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        <div className="flex justify-start">
          <div className="rounded-xl px-3 py-2 text-sm max-w-[92%] bg-gray-50 border border-gray-200 space-y-1.5">
            <p>Hi {user?.name.split(" ")[0]}, I'm {ASSISTANT_NAME}, your sponsorship assistant.</p>
            <p>I work from the team's live data as of {fdate(asOf)}. I can tell you whether we're on track, which campaigns or deals need attention, and what to do next. I can also draft tasks, log interactions or update deals for you. Nothing is saved until you click Confirm.</p>
            <p>What would you like to look at?</p>
          </div>
        </div>
        {msgs.map((m, mi) => (
          <div key={mi} className={cx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cx("rounded-xl px-3 py-2 text-sm max-w-[92%]", m.role === "user" ? "bg-indigo-600 text-white" : "bg-gray-50 border border-gray-200")}>
              {m.role === "user" ? m.content : <div className="md" onClick={onMdClick} dangerouslySetInnerHTML={{ __html: marked.parse(m.content, { async: false }) as string }} />}
              {m.drafts?.map((d, di) => (
                <div key={di} className="mt-2 bg-white border border-indigo-200 rounded-lg p-2.5">
                  <div className="text-xs font-semibold text-indigo-700 mb-1">Proposed: {d.kind}</div>
                  <table className="text-xs w-full">{Object.entries(d.display).map(([k, v]) => <tbody key={k}><tr><td className="text-gray-500 pr-2 align-top whitespace-nowrap">{k}</td><td className="text-gray-900">{v}</td></tr></tbody>)}</table>
                  {d.warnings.map((w, i) => <div key={i} className="text-[11px] text-amber-700 mt-1">{w}</div>)}
                  <div className="flex gap-1.5 mt-2">
                    {d.state === "pending" && <><Btn size="sm" variant="primary" onClick={() => confirmDraft(mi, di, d)}>Confirm</Btn><Btn size="sm" onClick={() => editDraft(d)}>Edit</Btn><Btn size="sm" variant="ghost" onClick={() => setDraft(mi, di, { state: "cancelled" })}>Cancel</Btn></>}
                    {d.state === "saved" && <span className="text-xs text-emerald-700">Created. {d.link && <button className="underline" onClick={() => router.push(href(d.link!))}>View {d.kind.toLowerCase()}</button>}</span>}
                    {d.state === "cancelled" && <span className="text-xs text-gray-400">Cancelled — nothing saved.</span>}
                  </div>
                </div>
              ))}
              {m.role === "assistant" && m.evidence && m.evidence.length > 0 && <div className="mt-2 pt-1.5 border-t border-gray-200 text-[11px] text-gray-500">Evidence — From: {m.evidence.join("; ")}</div>}
              {m.role === "assistant" && m.evidence && m.evidence.length === 0 && !m.drafts?.length && <div className="mt-2 pt-1.5 border-t border-gray-200 text-[11px] text-gray-500">Evidence — no data queried for this reply (as of {fdate(m.asOf)}).</div>}
            </div>
          </div>
        ))}
        {busy && <div className="text-sm text-gray-400">Working…</div>}
        <div ref={endRef} />
      </div>
      <div className="border-t px-3 py-2">
        <div className="flex flex-wrap gap-1 mb-2">{chips.map((c) => <button key={c} onClick={() => send(c)} className="text-[11px] px-2 py-0.5 rounded-full border border-gray-300 hover:bg-gray-50 text-gray-600">{c}</button>)}</div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          <Btn type="submit" variant="primary" disabled={busy || !input.trim()}>Send</Btn>
        </form>
      </div>
    </aside>
  );
}
