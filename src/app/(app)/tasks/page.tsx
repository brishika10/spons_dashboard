"use client";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { PageHeader, Btn, Tabs, Select, PriorityChip, Chip, OwnerLink, ContactLink, BrandLink, DealLink, CampaignLink, Empty, cx } from "@/components/ui";
import { taskBucket, addDays } from "@/lib/calc";
import { fdate } from "@/lib/format";
import type { Task } from "@/lib/types";

const BUCKETS = ["Overdue", "Today", "This week", "Later", "No date", "Done"];
const SRC_ICON: Record<string, string> = { manual: "Manual", interaction: "Log", ai: "AI", attention: "Alert" };

export default function Tasks() {
  const { db, user, asOf, isLead, act, openModal, openDrawer } = useApp();
  const p = useSearchParams();
  const [tab, setTab] = useState<string>(p.get("tab") ?? (p.get("owner") ? "all" : isLead ? "all" : "mine"));
  const [view, setView] = useState<"list" | "board" | "calendar">((p.get("view") as "list") ?? "list");
  const [owner, setOwner] = useState(p.get("owner") ?? "");
  const [status, setStatus] = useState(""); const [prio, setPrio] = useState(""); const [ltype, setLtype] = useState(""); const [src, setSrc] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [month, setMonth] = useState(asOf.slice(0, 7));
  const [drag, setDrag] = useState<string | null>(null);
  useEffect(() => { const t = p.get("task"); if (t) openDrawer({ type: "task", id: t }); }, [p, openDrawer]);

  const tasks = useMemo(() => db!.tasks.filter((t) => {
    const b = taskBucket(t, asOf);
    if (tab === "mine" && t.owner_id !== user!.owner_id) return false;
    if (tab === "overdue" && b !== "Overdue") return false;
    if (tab === "today" && b !== "Today") return false;
    if (tab === "week" && !["Today", "This week"].includes(b)) return false;
    if (tab === "done" && b !== "Done") return false;
    if (tab !== "done" && tab !== "all" && tab !== "mine" && b === "Done") return false;
    return (!owner || t.owner_id === owner) && (!status || t.status === status) && (!prio || t.priority === prio) && (!ltype || t.linked_type === ltype) && (!src || t.source === src) && (!from || (t.due_date ?? "") >= from) && (!to || (t.due_date ?? "9") <= to);
  }), [db, tab, owner, status, prio, ltype, src, from, to, asOf, user]);
  const open = db!.tasks.filter((t) => t.status !== "Done");
  const canEdit = (t: Task) => isLead || t.owner_id === user!.owner_id;
  const linked = (t: Task) => !t.linked_id ? <span className="text-gray-400">—</span> : t.linked_type === "brand" ? <BrandLink id={t.linked_id} /> : t.linked_type === "deal" ? <DealLink id={t.linked_id} /> : <CampaignLink id={t.linked_id} />;
  const bulk = async (patch: Record<string, unknown> | "delete") => {
    for (const id of sel) await act(patch === "delete" ? "delete_task" : "update_task", patch === "delete" ? { task_id: id } : { task_id: id, ...patch }, { toast: false });
    setSel(new Set()); openDrawer(null);
  };

  return (
    <div>
      <PageHeader title="Tasks" sub={`${open.length} open, ${open.filter((t) => taskBucket(t, asOf) === "Overdue").length} overdue (as of ${fdate(asOf)})`} right={<>
        <div className="flex rounded-lg border border-gray-300 overflow-hidden">{(["list", "board", "calendar"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={cx("px-3 py-1.5 text-sm capitalize", view === v ? "bg-indigo-600 text-white" : "bg-white")}>{v}</button>)}</div>
        <Btn variant="primary" onClick={() => openModal({ type: "task" })}>+ Task</Btn>
      </>} />
      <Tabs tabs={[...(user!.owner_id ? [{ key: "mine", label: "My tasks" }] : []), { key: "all", label: "All" }, { key: "overdue", label: "Overdue" }, { key: "today", label: "Due today" }, { key: "week", label: "This week" }, { key: "done", label: "Done" }]} value={tab} onChange={setTab} />
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        <Select value={owner} onChange={setOwner} placeholder="All owners" options={db!.team.map((t) => ({ value: t.owner_id, label: t.owner_name }))} />
        <Select value={status} onChange={setStatus} placeholder="Any status" options={["To do", "In progress", "Done"].map((x) => ({ value: x, label: x }))} />
        <Select value={prio} onChange={setPrio} placeholder="Any priority" options={["High", "Medium", "Low"].map((x) => ({ value: x, label: x }))} />
        <Select value={ltype} onChange={setLtype} placeholder="Any link" options={["brand", "deal", "campaign"].map((x) => ({ value: x, label: x }))} />
        <Select value={src} onChange={setSrc} placeholder="Any source" options={[["manual", "Manual"], ["interaction", "Interaction log"], ["ai", "AI"], ["attention", "Attention item"]].map(([v, l]) => ({ value: v, label: l }))} />
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-sm" title="Due from" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-sm" title="Due to" />
      </div>
      {sel.size > 0 && <div className="flex items-center gap-2 mb-3 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2 text-sm">{sel.size} selected
        <Btn size="sm" onClick={() => bulk({ status: "Done" })}>Mark done</Btn>
        {isLead && <select className="border rounded px-1 py-0.5 text-sm" value="" onChange={(e) => e.target.value && bulk({ owner_id: e.target.value })}><option value="">Change owner…</option>{db!.team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select>}
        <input type="date" className="border rounded px-1 py-0.5 text-sm" onChange={(e) => e.target.value && bulk({ due_date: e.target.value })} title="Change due date" />
        <Btn size="sm" variant="danger" onClick={() => confirm(`Delete ${sel.size} tasks?`) && bulk("delete")}>Delete</Btn>
        <Btn size="sm" variant="ghost" onClick={() => setSel(new Set())}>Clear</Btn></div>}

      {view === "list" && (tasks.length ? BUCKETS.map((b) => {
        const rows = tasks.filter((t) => taskBucket(t, asOf) === b).sort((x, y) => ((x.due_date ?? "") < (y.due_date ?? "") ? -1 : 1));
        if (!rows.length) return null;
        return (
          <div key={b} className="mb-4">
            <h3 className={cx("text-sm font-semibold mb-1", b === "Overdue" && "text-red-600")}>{b} <span className="text-gray-400 font-normal">{rows.length}</span></h3>
            <div className="overflow-x-auto bg-white border rounded-lg"><table className="w-full text-sm"><thead className="bg-gray-50 text-xs text-gray-600"><tr><th className="w-8" /><th className="text-left px-2 py-1.5">Title</th><th className="text-left px-2">Linked</th><th className="text-left px-2">Contact</th><th className="text-left px-2">Owner</th><th className="text-left px-2">Due</th><th className="text-left px-2">Priority</th><th className="text-left px-2">Status</th><th className="px-2">Src</th><th className="text-left px-2">Created</th></tr></thead>
              <tbody>{rows.map((t) => (
                <tr key={t.task_id} className="border-t">
                  <td className="px-2"><input type="checkbox" checked={sel.has(t.task_id)} onChange={() => { const s = new Set(sel); if (s.has(t.task_id)) s.delete(t.task_id); else s.add(t.task_id); setSel(s); }} /></td>
                  <td className="px-2 py-1.5"><button className={cx("text-left hover:underline", t.status === "Done" && "line-through text-gray-400")} onClick={() => openDrawer({ type: "task", id: t.task_id })}>{t.title}</button></td>
                  <td className="px-2">{linked(t)}</td><td className="px-2"><ContactLink id={t.contact_id} /></td><td className="px-2 whitespace-nowrap"><OwnerLink id={t.owner_id} /></td>
                  <td className="px-2"><input type="date" disabled={!canEdit(t)} value={t.due_date ?? ""} onChange={(e) => act("update_task", { task_id: t.task_id, due_date: e.target.value })} className={cx("border-0 bg-transparent text-sm", b === "Overdue" && "text-red-600")} /></td>
                  <td className="px-2"><select disabled={!canEdit(t)} value={t.priority} onChange={(e) => act("update_task", { task_id: t.task_id, priority: e.target.value })} className="text-xs border rounded px-1">{["High", "Medium", "Low"].map((x) => <option key={x}>{x}</option>)}</select></td>
                  <td className="px-2"><select disabled={!canEdit(t)} value={t.status} onChange={(e) => act("update_task", { task_id: t.task_id, status: e.target.value }, { toast: e.target.value === "Done" ? "Task done" : undefined })} className="text-xs border rounded px-1">{["To do", "In progress", "Done"].map((x) => <option key={x}>{x}</option>)}</select></td>
                  <td className="px-2 text-center" title={t.source}>{SRC_ICON[t.source] ?? "•"}</td>
                  <td className="px-2 text-xs text-gray-500 whitespace-nowrap">{db!.users.find((u) => u.user_id === t.created_by)?.name ?? "—"} · {fdate(t.created_at)}</td>
                </tr>))}</tbody></table></div>
          </div>
        );
      }) : <Empty text="No tasks match." action={<Btn size="sm" onClick={() => openModal({ type: "task" })}>+ Task</Btn>} />)}

      {view === "board" && <div className="grid grid-cols-1 md:grid-cols-3 gap-3">{["To do", "In progress", "Done"].map((st) => (
        <div key={st} onDragOver={(e) => e.preventDefault()} onDrop={() => { const t = db!.tasks.find((x) => x.task_id === drag); if (t && t.status !== st && canEdit(t)) act("update_task", { task_id: t.task_id, status: st }); setDrag(null); }} className="bg-gray-100/70 border rounded-xl p-2 min-h-40">
          <div className="text-sm font-semibold px-1 mb-2">{st} <span className="text-gray-400">{tasks.filter((t) => t.status === st).length}</span></div>
          <div className="space-y-2">{tasks.filter((t) => t.status === st).map((t) => <div key={t.task_id} draggable={canEdit(t)} onDragStart={() => setDrag(t.task_id)} onClick={() => openDrawer({ type: "task", id: t.task_id })} className="bg-white border rounded-lg p-2 text-sm cursor-grab shadow-sm"><div className="font-medium">{t.title}</div><div className="flex items-center justify-between mt-1 text-xs"><span className={cx(taskBucket(t, asOf) === "Overdue" && "text-red-600")}>{fdate(t.due_date)}</span><PriorityChip p={t.priority} /></div><div className="text-xs text-gray-500 mt-1">{db!.team.find((m) => m.owner_id === t.owner_id)?.owner_name}</div></div>)}</div>
        </div>))}</div>}

      {view === "calendar" && <Calendar month={month} setMonth={setMonth} tasks={tasks} />}
    </div>
  );
}

function Calendar({ month, setMonth, tasks }: { month: string; setMonth: (m: string) => void; tasks: Task[] }) {
  const { openModal, openDrawer, asOf } = useApp();
  const first = `${month}-01`;
  const dow = (new Date(first + "T00:00:00Z").getUTCDay() + 6) % 7;
  const start = addDays(first, -dow);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const shift = (n: number) => { const d = new Date(first + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  return (
    <div className="bg-white border rounded-xl p-3">
      <div className="flex items-center justify-between mb-2"><Btn size="sm" onClick={() => shift(-1)}>‹</Btn><span className="font-semibold">{fdate(first).slice(2)}</span><Btn size="sm" onClick={() => shift(1)}>›</Btn></div>
      <div className="grid grid-cols-7 text-xs text-gray-500 mb-1">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-1">{d}</div>)}</div>
      <div className="grid grid-cols-7 gap-px bg-gray-200 border">{days.map((d) => {
        const ts = tasks.filter((t) => t.due_date === d); const fest = d === "2025-04-12" || d === "2025-04-13";
        return <div key={d} onClick={() => !ts.length && openModal({ type: "task", prefill: { due_date: d } })} className={cx("min-h-24 p-1 text-xs cursor-pointer", d.slice(0, 7) === month ? "bg-white" : "bg-gray-50 text-gray-400", fest && "bg-amber-50", d === asOf && "ring-2 ring-indigo-400 ring-inset")}>
          <div className="flex justify-between"><span>{+d.slice(8)}</span>{fest && <Chip color="amber">Fest</Chip>}</div>
          {ts.slice(0, 3).map((t) => <button key={t.task_id} onClick={(e) => { e.stopPropagation(); openDrawer({ type: "task", id: t.task_id }); }} className={cx("block w-full truncate text-left rounded px-1 mt-0.5", t.status === "Done" ? "bg-gray-100 line-through" : "bg-indigo-50 text-indigo-800")}>{t.title}</button>)}
          {ts.length > 3 && <div className="text-gray-500">+{ts.length - 3} more</div>}
        </div>;
      })}</div>
    </div>
  );
}
