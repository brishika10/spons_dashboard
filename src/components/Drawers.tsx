"use client";
import React, { useState } from "react";
import { useApp } from "./AppContext";
import { Btn, Chip, Drawer, Field, inputCls, BrandLink, outcomeColor, PriorityChip, DealLink, CampaignLink, cx, AutoInput } from "./ui";
import { brandTimeline, taskBucket } from "@/lib/calc";
import { fdate, ftime, label } from "@/lib/format";

export default function Drawers() {
  const { drawer, openDrawer } = useApp();
  if (!drawer) return null;
  const close = () => openDrawer(null);
  return drawer.type === "contact" ? <ContactDrawer id={drawer.id} onClose={close} /> : <TaskDrawer id={drawer.id} onClose={close} />;
}

function ContactDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { db, snap, openModal, act } = useApp();
  const c = db!.contacts.find((x) => x.contact_id === id);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ contact_name: "", job_title: "", phone: "", email: "", linkedin: "", other_details: "" });
  if (!c) return null;
  const ints = snap!.interactions.filter((i) => i.contact_id === id).reverse();
  const opted = snap!.optedOut.has(id) || !!c.do_not_contact;
  const startEdit = () => { setForm({ contact_name: c.contact_name, job_title: c.job_title, phone: c.phone ?? "", email: c.email ?? "", linkedin: c.linkedin ?? "", other_details: c.other_details ?? "" }); setEditing(true); };
  const save = async () => { if (await act("update_contact", { contact_id: id, ...form }, { toast: "Contact updated." })) setEditing(false); };
  const titles = [...new Set(db!.contacts.map((x) => x.job_title))];
  const row = (k: string, v: React.ReactNode) => <div className="flex gap-3 py-1"><span className="w-24 shrink-0 text-gray-500">{k}</span><span className="min-w-0 break-words">{v || <span className="text-gray-400">Not added</span>}</span></div>;
  return (
    <Drawer title={c.contact_name} onClose={onClose}>
      {editing ? (
        <div className="mb-4">
          <Field label="Name" required><input className={inputCls} value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} /></Field>
          <Field label="Job title" required><AutoInput value={form.job_title} onChange={(v) => setForm({ ...form, job_title: v })} suggestions={titles} /></Field>
          <Field label="Phone"><input className={inputCls} type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email"><input className={inputCls} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="LinkedIn"><input className={inputCls} value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} /></Field>
          <Field label="Other details"><textarea rows={2} className={inputCls} value={form.other_details} onChange={(e) => setForm({ ...form, other_details: e.target.value })} /></Field>
          <div className="flex gap-2"><Btn variant="primary" size="sm" disabled={!form.contact_name.trim() || !form.job_title.trim()} onClick={save}>Save</Btn><Btn size="sm" onClick={() => setEditing(false)}>Cancel</Btn></div>
        </div>
      ) : (
        <div className="text-sm mb-4">
          {row("Job title", c.job_title)}
          {row("Brand", <BrandLink id={c.brand_id} />)}
          {row("Phone", c.phone ? <a className="text-indigo-700 hover:underline" href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a> : null)}
          {row("Email", c.email ? <a className="text-indigo-700 hover:underline" href={`mailto:${c.email}`}>{c.email}</a> : null)}
          {row("LinkedIn", c.linkedin ? <a className="text-indigo-700 hover:underline" href={/^https?:/.test(c.linkedin) ? c.linkedin : `https://${c.linkedin}`} target="_blank" rel="noreferrer">{c.linkedin}</a> : null)}
          {row("Other", c.other_details)}
          <div className="text-xs text-gray-500 mt-2">Added {fdate(c.created_at)} · {c.source === "user" ? "entered in app" : "from dataset"}</div>
          {opted && <div className="mt-2"><Chip color="black">Do not contact (opted out)</Chip></div>}
        </div>
      )}
      <div className="flex gap-2 mb-4">
        <Btn variant="primary" size="sm" disabled={opted} onClick={() => { onClose(); openModal({ type: "log", prefill: { brand_id: c.brand_id, contact_id: id } }); }}>Log interaction</Btn>
        <Btn size="sm" onClick={() => { onClose(); openModal({ type: "task", prefill: { linked_type: "brand", linked_id: c.brand_id, contact_id: id, title: `Follow up with ${c.contact_name}` } }); }}>+ Task</Btn>
        {!editing && <Btn size="sm" variant="ghost" onClick={startEdit}>Edit details</Btn>}
      </div>
      <h4 className="text-sm font-semibold mb-2">Interactions ({ints.length})</h4>
      <div className="space-y-2">
        {ints.map((i) => <div key={i.interaction_id} className="border rounded-lg p-2 text-sm"><div className="flex items-center justify-between"><span className="font-medium">{label(i.event_type)}</span><Chip color={outcomeColor(i.outcome)}>{label(i.outcome)}</Chip></div><div className="text-xs text-gray-500">{ftime(i.occurred_at)} · {db!.campaigns.find((x) => x.sponsor_campaign_id === i.sponsor_campaign_id)?.campaign_name} · {i.channel}</div>{(snap!.details.get(i.interaction_id)?.notes || i.summary) && <div className="text-xs text-gray-700 mt-1">{snap!.details.get(i.interaction_id)?.notes || i.summary}</div>}</div>)}
        {!ints.length && <div className="text-sm text-gray-400">No interactions as of this date.</div>}
      </div>
    </Drawer>
  );
}

function TaskDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { db, user, act, asOf, isLead } = useApp();
  const t = db!.tasks.find((x) => x.task_id === id);
  const [comment, setComment] = useState("");
  if (!t) return <Drawer title="Task" onClose={onClose}><div className="text-sm text-gray-500">This task no longer exists.</div></Drawer>;
  const canEdit = isLead || t.owner_id === user!.owner_id;
  const comments = db!.taskComments.filter((c) => c.task_id === id);
  const who = (uid: string) => db!.users.find((u) => u.user_id === uid)?.name ?? uid;
  const upd = (patch: Record<string, unknown>) => act("update_task", { task_id: id, ...patch });
  const bucket = taskBucket(t, asOf);
  return (
    <Drawer title="Task" onClose={onClose}>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mb-3">Read only: owned by {db!.team.find((m) => m.owner_id === t.owner_id)?.owner_name}.</div>}
      <Field label="Title"><input className={inputCls} defaultValue={t.title} disabled={!canEdit} onBlur={(e) => e.target.value !== t.title && e.target.value && upd({ title: e.target.value })} /></Field>
      <Field label="Description"><textarea rows={2} className={inputCls} defaultValue={t.description ?? ""} disabled={!canEdit} onBlur={(e) => e.target.value !== (t.description ?? "") && upd({ description: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Status"><select className={inputCls} value={t.status} disabled={!canEdit} onChange={(e) => upd({ status: e.target.value })}>{["To do", "In progress", "Done"].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Priority"><select className={inputCls} value={t.priority} disabled={!canEdit} onChange={(e) => upd({ priority: e.target.value })}>{["High", "Medium", "Low"].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Due date"><input type="date" className={cx(inputCls, bucket === "Overdue" && "text-red-600")} value={t.due_date ?? ""} disabled={!canEdit} onChange={(e) => upd({ due_date: e.target.value })} /></Field>
        <Field label="Owner"><select className={inputCls} value={t.owner_id} disabled={!isLead} onChange={(e) => upd({ owner_id: e.target.value })}>{db!.team.map((m) => <option key={m.owner_id} value={m.owner_id}>{m.owner_name}</option>)}</select></Field>
      </div>
      {t.linked_id && <div className="border rounded-lg p-3 text-sm mb-3 bg-gray-50"><div className="text-xs text-gray-500 mb-1">Linked {t.linked_type}</div>{t.linked_type === "brand" ? <BrandLink id={t.linked_id} /> : t.linked_type === "deal" ? <DealLink id={t.linked_id} /> : <CampaignLink id={t.linked_id} />}</div>}
      <div className="text-xs text-gray-500 mb-3">Source: {t.source} · created by {who(t.created_by ?? "")} on {fdate(t.created_at)}{t.completed_at ? ` · done ${fdate(t.completed_at)}` : ""}</div>
      <div className="flex gap-2 mb-5">
        {t.status !== "Done" && canEdit && <Btn variant="primary" size="sm" onClick={() => upd({ status: "Done" })}>Mark done</Btn>}
        {canEdit && <Btn variant="danger" size="sm" onClick={async () => { if (confirm("Delete this task?") && (await act("delete_task", { task_id: id }, { toast: "Task deleted." }))) onClose(); }}>Delete</Btn>}
        <PriorityChip p={t.priority} />
      </div>
      <h4 className="text-sm font-semibold mb-2">Comments</h4>
      <div className="space-y-2 mb-2">{comments.filter((c) => (c as unknown as { kind?: string }).kind !== "activity").map((c) => <div key={c.comment_id} className="text-sm border rounded p-2"><div className="text-xs text-gray-500">{who(c.author_id)} · {ftime(c.created_at)}</div>{c.text}</div>)}</div>
      <div className="flex gap-2 mb-5"><input className={inputCls} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment" /><Btn size="sm" disabled={!comment.trim()} onClick={async () => { if (await act("add_task_comment", { task_id: id, text: comment }, { toast: "Comment added." })) setComment(""); }}>Post</Btn></div>
      <h4 className="text-sm font-semibold mb-2">Activity</h4>
      <ul className="text-xs text-gray-600 space-y-1">{comments.filter((c) => (c as unknown as { kind?: string }).kind === "activity").map((c) => <li key={c.comment_id}>{ftime(c.created_at)} — {c.text} ({who(c.author_id)})</li>)}</ul>
    </Drawer>
  );
}

// ---------- shared timeline (Brand detail + Deal detail) ----------
const FILTERS: Record<string, (k: string) => boolean> = {
  All: () => true, Outreach: (k) => ["outreach_sent", "delivered", "introduction_received", "web_inbound", "follow_up"].includes(k), Replies: (k) => ["replied", "opt_out"].includes(k),
  Meetings: (k) => k.startsWith("meeting"), "Status changes": (k) => ["status", "deal"].includes(k), Notes: (k) => k === "task",
};
export function Timeline({ brand_id }: { brand_id: string }) {
  const { snap, db, act, openModal } = useApp();
  const [f, setF] = useState("All");
  const [open, setOpen] = useState<string | null>(null);
  const events = brandTimeline(snap!, brand_id).filter((e) => FILTERS[f](e.kind));
  const dot = (k: string) => (["replied", "web_inbound", "introduction_received"].includes(k) ? "bg-emerald-500" : k.startsWith("meeting") ? "bg-sky-500" : k === "opt_out" ? "bg-gray-900" : k === "deal" ? "bg-violet-500" : k === "status" ? "bg-amber-500" : "bg-gray-300");
  return (
    <div>
      <div className="flex flex-wrap gap-1 mb-3">{Object.keys(FILTERS).map((k) => <button key={k} onClick={() => setF(k)} className={cx("px-2.5 py-0.5 rounded-full border text-xs", f === k ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-gray-600 border-gray-300")}>{k}</button>)}</div>
      <ol className="relative border-l border-gray-200 ml-2">
        {events.map((e, idx) => {
          const key = `${e.at}-${idx}`;
          const isUser = e.source === "user";
          const ex = e.extra as Record<string, unknown> | undefined;
          return (
            <li key={key} className={cx("ml-4 mb-3", e.origin && "ml-8")}>
              <span className={cx("absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white", dot(e.kind))} />
              <div className="cursor-pointer" onClick={() => setOpen(open === key ? null : key)}>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">{label(e.title)}</span>
                  {e.outcome && <Chip color={outcomeColor(e.outcome)}>{label(e.outcome)}</Chip>}
                  {e.campaign_id && <Chip color="indigo">{db!.campaigns.find((c) => c.sponsor_campaign_id === e.campaign_id)?.campaign_name}</Chip>}
                  {e.channel && <span className="text-xs text-gray-400">{e.channel}</span>}
                  {isUser && <Chip color="violet">user</Chip>}
                </div>
                <div className="text-xs text-gray-500">{ftime(e.at)}{e.contact_id && <> · {db!.contacts.find((c) => c.contact_id === e.contact_id)?.contact_name}</>}{e.logged_by && <> · by {snap!.teamName(e.logged_by)}</>}</div>
                {e.detail && <div className="text-sm text-gray-700 mt-0.5">{e.detail}</div>}
              </div>
              {open === key && ex && (
                <div className="mt-2 text-xs bg-gray-50 border rounded p-2 space-y-0.5">
                  {ex.sentiment ? <div>How it went: <b>{String(ex.sentiment)}</b></div> : null}
                  {ex.next_contact_date ? <div>Next contact: <b>{fdate(String(ex.next_contact_date))}</b> · {String(ex.next_action ?? "")}</div> : null}
                  {ex.budget_mentioned_inr ? <div>Budget mentioned: Rs {Number(ex.budget_mentioned_inr).toLocaleString("en-IN")}</div> : null}
                  {ex.interest_areas ? <div>Interest: {String(ex.interest_areas)}</div> : null}
                  {ex.decision_maker_involved != null ? <div>Decision maker involved: {ex.decision_maker_involved ? "yes" : "no"}</div> : null}
                  {ex.objections ? <div>Objections: {String(ex.objections)}</div> : null}
                  {isUser && e.interaction_id && <div className="flex gap-2 pt-1">
                    <Btn size="sm" onClick={() => { const n = prompt("Edit notes", e.detail); if (n != null) act("update_interaction", { interaction_id: e.interaction_id, notes: n }); }}>Edit</Btn>
                    <Btn size="sm" variant="danger" onClick={() => confirm("Delete this logged interaction?") && act("delete_interaction", { interaction_id: e.interaction_id }, { toast: "Interaction deleted." })}>Delete</Btn>
                  </div>}
                </div>
              )}
              {open === key && !ex && isUser && e.interaction_id && <div className="mt-1"><Btn size="sm" variant="danger" onClick={() => act("delete_interaction", { interaction_id: e.interaction_id })}>Delete</Btn></div>}
            </li>
          );
        })}
      </ol>
      {!events.length && <div className="text-sm text-gray-400 py-4">No events as of this date. <button className="text-indigo-700" onClick={() => openModal({ type: "log", prefill: { brand_id } })}>Log interaction</button></div>}
    </div>
  );
}
