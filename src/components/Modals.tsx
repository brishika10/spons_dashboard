"use client";
import React, { useEffect, useRef, useState } from "react";
import { useApp } from "./AppContext";
import { Btn, Field, Modal, inputCls, cx, Chip, FlagChip, AutoInput } from "./ui";
import { addDays, STAGES, OPEN_STAGES } from "@/lib/calc";
import { inr, label, pct, fdate } from "@/lib/format";

const CHANNELS = ["Call", "Email", "LinkedIn", "In person", "WhatsApp"];
const TYPES = ["outreach_sent", "replied", "meeting_booked", "meeting_held", "introduction_received", "web_inbound", "follow_up", "opt_out"];
const OUTCOMES_BY_TYPE: Record<string, string[]> = {
  outreach_sent: ["no_response", "neutral"], replied: ["positive", "neutral", "not_interested", "wrong_contact"], meeting_booked: ["scheduled"], meeting_held: ["attended", "positive", "neutral", "not_interested"],
  introduction_received: ["positive", "neutral"], web_inbound: ["positive", "neutral"], follow_up: ["positive", "neutral", "not_interested", "no_response", "scheduled"], opt_out: ["do_not_contact"],
};
const NEXT_ACTIONS = ["Send proposal", "Call back", "Share deck", "Intro to decision maker", "Other"];
const INTERESTS = ["title", "pro-show", "stalls", "events", "merchandise", "digital"];
const OBJECTIONS = ["budget", "timing", "audience fit", "approvals", "other"];

export function SearchSelect({ value, onChange, options, placeholder }: { value: string; onChange: (v: string) => void; options: { value: string; label: string; sub?: string }[]; placeholder?: string }) {
  const [q, setQ] = useState(""); const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, []);
  const cur = options.find((o) => o.value === value);
  const list = options.filter((o) => !q || (o.label + " " + (o.sub ?? "")).toLowerCase().includes(q.toLowerCase())).slice(0, 50);
  return (
    <div className="relative" ref={ref}>
      <input className={inputCls} value={open ? q : cur?.label ?? ""} placeholder={placeholder ?? "Search…"} onFocus={() => { setOpen(true); setQ(""); }} onChange={(e) => setQ(e.target.value)} />
      {open && <div className="absolute z-50 w-full mt-1 bg-white border rounded-lg shadow-lg max-h-56 overflow-y-auto text-sm">{list.map((o) => <button type="button" key={o.value} onClick={() => { onChange(o.value); setOpen(false); }} className={cx("block w-full text-left px-3 py-1.5 hover:bg-indigo-50", o.value === value && "bg-indigo-50")}>{o.label}{o.sub && <span className="text-gray-400 text-xs"> · {o.sub}</span>}</button>)}{!list.length && <div className="px-3 py-2 text-gray-400">No matches</div>}</div>}
    </div>
  );
}
function Toggle({ options, value, onChange }: { options: string[]; value: string; onChange: (v: string) => void }) {
  return <div className="flex gap-1 flex-wrap">{options.map((o) => <button type="button" key={o} onClick={() => onChange(value === o ? "" : o)} className={cx("px-2.5 py-1 rounded-lg border text-sm", value === o ? "bg-indigo-600 border-indigo-600 text-white" : "bg-white border-gray-300 text-gray-700")}>{o}</button>)}</div>;
}
function Multi({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return <div className="flex gap-1 flex-wrap">{options.map((o) => <button type="button" key={o} onClick={() => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])} className={cx("px-2 py-0.5 rounded-full border text-xs", value.includes(o) ? "bg-indigo-50 border-indigo-400 text-indigo-700" : "bg-white border-gray-300 text-gray-600")}>{o}</button>)}</div>;
}

type ContactDraft = { contact_name: string; job_title: string; phone: string; email: string; linkedin: string; other_details: string };
const emptyContact: ContactDraft = { contact_name: "", job_title: "", phone: "", email: "", linkedin: "", other_details: "" };

/** Optional contact details shared by the log-interaction and add-contact forms. */
function ContactDetailFields({ c, set }: { c: ContactDraft; set: (c: ContactDraft) => void }) {
  return (
    <div className="grid grid-cols-2 gap-x-4">
      <Field label="Phone"><input className={inputCls} type="tel" value={c.phone} onChange={(e) => set({ ...c, phone: e.target.value })} /></Field>
      <Field label="Email"><input className={inputCls} type="email" value={c.email} onChange={(e) => set({ ...c, email: e.target.value })} /></Field>
      <Field label="LinkedIn"><input className={inputCls} value={c.linkedin} onChange={(e) => set({ ...c, linkedin: e.target.value })} /></Field>
      <Field label="Other details"><input className={inputCls} value={c.other_details} onChange={(e) => set({ ...c, other_details: e.target.value })} /></Field>
    </div>
  );
}

export default function Modals() {
  const { modal, closeModal } = useApp();
  if (!modal) return null;
  switch (modal.type) {
    case "log": return <LogInteractionModal prefill={modal.prefill} onClose={closeModal} />;
    case "task": return <TaskModal prefill={modal.prefill} task_id={modal.task_id} onClose={closeModal} />;
    case "deal": return <DealModal prefill={modal.prefill} opportunity_id={modal.opportunity_id} onClose={closeModal} />;
    case "campaign": return <CampaignModal id={modal.sponsor_campaign_id} tab={modal.tab} onClose={closeModal} />;
    case "brand": return <BrandModal onClose={closeModal} />;
    case "contact_add": return <ContactModal brand_id={modal.brand_id} onClose={closeModal} />;
    case "status": return <StatusModal brand_id={modal.brand_id} status={modal.status} onClose={closeModal} />;
    case "move": return <MoveModal id={modal.opportunity_id} to={modal.to} onClose={closeModal} />;
    case "dismiss": return <DismissModal item_key={modal.item_key} onClose={closeModal} />;
    case "reassign": return <ReassignModal owner_id={modal.owner_id} onClose={closeModal} />;
    case "settings": return <SettingsModal onClose={closeModal} />;
    case "datanotes": return <DataNotesModal onClose={closeModal} />;
    case "qualify_prompt": return <StatusModal brand_id={modal.brand_id} status="qualified" prompt={`Positive outcome logged. Mark ${modal.brand_name} as qualified?`} onClose={closeModal} />;
  }
}

// ---------------- 12.1 Log interaction ----------------
function LogInteractionModal({ prefill, onClose }: { prefill?: Record<string, unknown>; onClose: () => void }) {
  const { db, snap, user, asOf, act, openModal, isLead } = useApp();
  const [f, setF] = useState<Record<string, unknown>>(() => {
    const brand_id = (prefill?.brand_id as string) ?? "";
    const last = brand_id ? snap!.lastIntByBrand.get(brand_id) : undefined;
    return { brand_id, contact_id: (prefill?.contact_id as string) ?? "", occurred_at: `${asOf}T${new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(11, 16)}`, logged_by: user!.owner_id ?? db!.brands.find((b) => b.brand_id === brand_id)?.owner_id ?? "", sponsor_campaign_id: (prefill?.sponsor_campaign_id as string) ?? last?.sponsor_campaign_id ?? "", channel: "Call", event_type: (prefill?.event_type as string) ?? "", outcome: "", sentiment: "", notes: "", origin_interaction_id: "", follow_up_needed: false, next_contact_date: addDays(asOf, 2), next_action: "Call back", create_task: true, budget_mentioned_inr: "", interest_areas: [], decision_maker_involved: "", objections: [] };
  });
  const [showDeal, setShowDeal] = useState(false);
  // One box each for brand and contact: picking a suggestion uses the existing record,
  // anything else typed is saved as a new brand / contact.
  const [brandText, setBrandText] = useState(() => db!.brands.find((b) => b.brand_id === prefill?.brand_id)?.brand_name ?? "");
  const [contactText, setContactText] = useState(() => db!.contacts.find((c) => c.contact_id === prefill?.contact_id)?.contact_name ?? "");
  const [nb, setNb] = useState({ industry: "", owner_id: user!.owner_id ?? "" });
  const [nc, setNc] = useState<ContactDraft>(emptyContact);
  const norm = (x: string) => x.trim().toLowerCase();
  const matchedBrand = brandText.trim() ? db!.brands.find((b) => norm(b.brand_name) === norm(brandText)) : undefined;
  const newBrand = !!brandText.trim() && !matchedBrand;
  const brandContacts = matchedBrand ? db!.contacts.filter((c) => c.brand_id === matchedBrand.brand_id) : [];
  const matchedContact = contactText.trim() ? brandContacts.find((c) => norm(c.contact_name) === norm(contactText)) : undefined;
  const newContact = !!contactText.trim() && !matchedContact;
  const jobTitles = [...new Set(db!.contacts.map((c) => c.job_title))].sort();
  const industries = [...new Set(db!.brands.map((b) => b.industry))].sort();
  const [err, setErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  const optedOut = (id: string) => snap!.optedOut.has(id) || !!db!.contacts.find((c) => c.contact_id === id)?.do_not_contact;
  const earlier = matchedContact ? snap!.interactions.filter((i) => i.contact_id === matchedContact.contact_id).slice(-15).reverse() : [];
  const brandId = matchedBrand?.brand_id;
  useEffect(() => { if (brandId) { const l = snap!.lastIntByBrand.get(brandId); setF((p) => (p.sponsor_campaign_id ? p : { ...p, sponsor_campaign_id: l?.sponsor_campaign_id ?? "" })); } }, [brandId, snap]);

  const save = async (again: boolean) => {
    const e: Record<string, string> = {};
    for (const k of ["occurred_at", "logged_by", "sponsor_campaign_id", "channel", "event_type", "outcome"]) if (!f[k]) e[k] = "Required";
    if (!brandText.trim()) e.brand = "Required";
    if (newBrand && !nb.industry.trim()) e.nb_industry = "Required for a new brand";
    if (newBrand && isLead && !nb.owner_id) e.nb_owner = "Required for a new brand";
    if (!contactText.trim()) e.contact = "Required";
    if (newContact && !nc.job_title.trim()) e.nc_title = "Required for a new contact";
    if (f.follow_up_needed && !f.next_contact_date) e.next_contact_date = "Required when follow-up is needed";
    setErr(e); if (Object.keys(e).length) return;
    setSaving(true);
    const occurred = `${String(f.occurred_at).slice(0, 16)}:00+05:30`;
    const r = await act("log_interaction", {
      ...f,
      brand_id: newBrand ? null : matchedBrand!.brand_id, contact_id: newContact ? null : matchedContact!.contact_id,
      new_brand: newBrand ? { brand_name: brandText.trim(), industry: nb.industry, owner_id: nb.owner_id } : null,
      new_contact: newContact ? { ...nc, contact_name: contactText.trim() } : null,
      origin_interaction_id: newContact ? null : f.origin_interaction_id, occurred_at: occurred,
      budget_mentioned_inr: f.budget_mentioned_inr || null, decision_maker_involved: f.decision_maker_involved === "" ? null : f.decision_maker_involved === "yes",
    }, { toast: `Interaction logged${newBrand ? `; ${brandText.trim()} added as a new brand` : newContact ? `; ${contactText.trim()} added as a contact` : ""}. Metrics updated.` });
    setSaving(false);
    if (!r) return;
    if (r.suggest_qualify) { openModal({ type: "qualify_prompt", brand_id: String(r.brand_id), brand_name: String(r.brand_name) }); return; }
    if (again) { setContactText(""); setNc(emptyContact); setNb({ industry: "", owner_id: user!.owner_id ?? "" }); setF((p) => ({ ...p, event_type: "", outcome: "", notes: "", sentiment: "", origin_interaction_id: "" })); } else onClose();
  };

  return (
    <Modal title="Log interaction" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn disabled={saving} onClick={() => save(true)}>Save and log another</Btn><Btn variant="primary" disabled={saving} onClick={() => save(false)}>Save</Btn></>}>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Who and how</h4>
      <div className="grid grid-cols-2 gap-x-4">
        <Field label="Brand" required error={err.brand}>
          <AutoInput value={brandText} onChange={(v) => { setBrandText(v); setContactText(""); }} suggestions={db!.brands.map((b) => b.brand_name)} autoFocus={!brandText} />
          {matchedBrand && <span className="block text-[11px] text-gray-500 mt-0.5">{matchedBrand.industry} · owner {snap!.teamName(matchedBrand.owner_id)}</span>}
          {newBrand && <span className="block text-[11px] text-indigo-700 mt-0.5">New brand. It will be added when you save.</span>}
        </Field>
        <Field label="Contact" required error={err.contact}>
          <AutoInput value={contactText} onChange={setContactText} suggestions={brandContacts.map((c) => c.contact_name)} showAllOnFocus />
          {matchedContact && <span className="block text-[11px] text-gray-500 mt-0.5">{matchedContact.job_title}{matchedContact.phone ? ` · ${matchedContact.phone}` : ""}{matchedContact.email ? ` · ${matchedContact.email}` : ""}</span>}
          {matchedContact && optedOut(matchedContact.contact_id) && <span className="block text-[11px] text-red-600">This contact opted out. Do not contact.</span>}
          {newContact && <span className="block text-[11px] text-indigo-700 mt-0.5">New contact. Add their details below.</span>}
        </Field>
        {newBrand && <>
          <Field label="Industry" required error={err.nb_industry}><AutoInput value={nb.industry} onChange={(v) => setNb({ ...nb, industry: v })} suggestions={industries} /></Field>
          {isLead ? <Field label="Brand owner" required error={err.nb_owner}><select className={inputCls} value={nb.owner_id} onChange={(e) => setNb({ ...nb, owner_id: e.target.value })}><option value="">Select</option>{db!.team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></Field> : <div />}
        </>}
        {newContact && <div className="col-span-2 border border-gray-200 bg-gray-50 rounded-lg p-3 mb-3">
          <div className="grid grid-cols-2 gap-x-4">
            <Field label="Job title" required error={err.nc_title}><AutoInput value={nc.job_title} onChange={(v) => setNc({ ...nc, job_title: v })} suggestions={jobTitles} /></Field>
            <div />
          </div>
          <ContactDetailFields c={nc} set={setNc} />
        </div>}
        <Field label="Date and time (IST)" required><input type="datetime-local" className={inputCls} value={f.occurred_at as string} onChange={(e) => set("occurred_at", e.target.value)} /></Field>
        <Field label="Logged by" required error={err.logged_by}><select className={inputCls} value={f.logged_by as string} onChange={(e) => set("logged_by", e.target.value)} disabled={!isLead}><option value="">Select</option>{db!.team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></Field>
        <Field label="How we reached them (campaign)" required error={err.sponsor_campaign_id}><select className={inputCls} value={f.sponsor_campaign_id as string} onChange={(e) => set("sponsor_campaign_id", e.target.value)}><option value="">Select</option>{db!.campaigns.map((c) => <option key={c.sponsor_campaign_id} value={c.sponsor_campaign_id}>{c.campaign_name}</option>)}</select></Field>
        <Field label="Channel" required><select className={inputCls} value={f.channel as string} onChange={(e) => set("channel", e.target.value)}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></Field>
      </div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2 mt-2">What happened</h4>
      <div className="grid grid-cols-2 gap-x-4">
        <Field label="Interaction type" required error={err.event_type}><select className={inputCls} value={f.event_type as string} onChange={(e) => setF((p) => ({ ...p, event_type: e.target.value, outcome: OUTCOMES_BY_TYPE[e.target.value]?.length === 1 ? OUTCOMES_BY_TYPE[e.target.value][0] : "" }))}><option value="">Select</option>{TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></Field>
        <Field label="Outcome" required error={err.outcome}><select className={inputCls} value={f.outcome as string} onChange={(e) => set("outcome", e.target.value)} disabled={!f.event_type}><option value="">Select</option>{(OUTCOMES_BY_TYPE[f.event_type as string] ?? []).map((o) => <option key={o} value={o}>{label(o)}</option>)}</select></Field>
      </div>
      <Field label="How it went"><Toggle options={["Hot", "Warm", "Cold"]} value={f.sentiment as string} onChange={(v) => set("sentiment", v)} /></Field>
      <Field label="Notes"><textarea maxLength={1000} rows={3} className={inputCls} value={f.notes as string} onChange={(e) => set("notes", e.target.value)} /><span className="text-[11px] text-gray-400">{String(f.notes).length}/1000</span></Field>
      <Field label="Follow-up of (sets origin interaction)"><select className={inputCls} value={f.origin_interaction_id as string} onChange={(e) => set("origin_interaction_id", e.target.value)} disabled={!earlier.length}><option value="">{earlier.length ? "None" : "No earlier interactions with this contact"}</option>{earlier.map((i) => <option key={i.interaction_id} value={i.interaction_id}>{fdate(i.occurred_at)} · {label(i.event_type)} · {label(i.outcome)}</option>)}</select></Field>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2 mt-2">Next steps</h4>
      <Field label="Follow-up needed" required><Toggle options={["Yes", "No"]} value={f.follow_up_needed ? "Yes" : "No"} onChange={(v) => set("follow_up_needed", v === "Yes")} /></Field>
      {!!f.follow_up_needed && <div className="grid grid-cols-2 gap-x-4">
        <Field label="Next contact date" required error={err.next_contact_date}><input type="date" className={inputCls} value={f.next_contact_date as string} onChange={(e) => set("next_contact_date", e.target.value)} /></Field>
        <Field label="Next action" required><select className={inputCls} value={f.next_action as string} onChange={(e) => set("next_action", e.target.value)}>{NEXT_ACTIONS.map((a) => <option key={a}>{a}</option>)}</select></Field>
        <label className="flex items-center gap-2 text-sm col-span-2 mb-2"><input type="checkbox" checked={!!f.create_task} onChange={(e) => set("create_task", e.target.checked)} /> Create task for this (owner: Logged by, due on next contact date)</label>
      </div>}
      <button type="button" className="text-sm text-indigo-700 hover:underline mt-1" onClick={() => setShowDeal(!showDeal)}>{showDeal ? "− Hide deal details" : "+ Add deal details"}</button>
      {showDeal && <div className="mt-3 grid grid-cols-2 gap-x-4">
        <Field label="Budget mentioned (Rs)"><input type="number" min={0} className={inputCls} value={f.budget_mentioned_inr as string} onChange={(e) => set("budget_mentioned_inr", e.target.value)} /></Field>
        <Field label="Decision maker involved"><Toggle options={["yes", "no"]} value={f.decision_maker_involved as string} onChange={(v) => set("decision_maker_involved", v)} /></Field>
        <Field label="Interest area"><Multi options={INTERESTS} value={f.interest_areas as string[]} onChange={(v) => set("interest_areas", v)} /></Field>
        <Field label="Objections"><Multi options={OBJECTIONS} value={f.objections as string[]} onChange={(v) => set("objections", v)} /></Field>
      </div>}
    </Modal>
  );
}

// ---------------- 12.2 Task ----------------
function TaskModal({ prefill, task_id, onClose }: { prefill?: Record<string, unknown>; task_id?: string; onClose: () => void }) {
  const { db, user, asOf, act, isLead } = useApp();
  const existing = task_id ? db!.tasks.find((t) => t.task_id === task_id) : undefined;
  const [f, setF] = useState<Record<string, unknown>>(() => ({ title: "", description: "", linked_type: "", linked_id: "", contact_id: "", owner_id: user!.owner_id ?? "", due_date: addDays(asOf, 2), priority: "Medium", status: "To do", source: "manual", ...(existing ?? {}), ...(prefill ?? {}) }));
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  const linkedOptions = f.linked_type === "brand" ? db!.brands.map((b) => ({ value: b.brand_id, label: b.brand_name })) : f.linked_type === "deal" ? db!.opportunities.map((o) => ({ value: o.opportunity_id, label: o.opportunity_name })) : f.linked_type === "campaign" ? db!.campaigns.map((c) => ({ value: c.sponsor_campaign_id, label: c.campaign_name })) : [];
  const brandForContacts = f.linked_type === "brand" ? f.linked_id : f.linked_type === "deal" ? db!.opportunities.find((o) => o.opportunity_id === f.linked_id)?.brand_id : null;
  const canEdit = !existing || isLead || existing.owner_id === user!.owner_id;
  const save = async () => {
    const e: Record<string, string> = {};
    if (!f.title) e.title = "Required"; if (!f.due_date) e.due_date = "Required"; if (!f.owner_id) e.owner_id = "Required";
    setErr(e); if (Object.keys(e).length) return;
    const r = existing ? await act("update_task", { ...f, task_id }) : await act("create_task", f, { toast: "Task created." });
    if (r) onClose();
  };
  const del = async () => { if (confirm("Delete this task?")) { if (await act("delete_task", { task_id }, { toast: "Task deleted." })) onClose(); } };
  return (
    <Modal title={existing ? "Edit task" : "New task"} onClose={onClose} footer={<>{existing && canEdit && <Btn variant="danger" onClick={del} className="mr-auto">Delete</Btn>}<Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={!canEdit}>Save</Btn></>}>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mb-3">You can view this task but only its owner or the lead can edit it.</div>}
      <Field label="Title" required error={err.title}><input className={inputCls} value={f.title as string} onChange={(e) => set("title", e.target.value)} autoFocus /></Field>
      <Field label="Description"><textarea rows={2} className={inputCls} value={(f.description as string) ?? ""} onChange={(e) => set("description", e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-x-4">
        <Field label="Linked type"><select className={inputCls} value={(f.linked_type as string) ?? ""} onChange={(e) => setF((p) => ({ ...p, linked_type: e.target.value, linked_id: "", contact_id: "" }))}><option value="">None</option><option value="brand">Brand</option><option value="deal">Deal</option><option value="campaign">Campaign</option></select></Field>
        <Field label="Linked item">{f.linked_type ? <SearchSelect value={(f.linked_id as string) ?? ""} onChange={(v) => set("linked_id", v)} options={linkedOptions} /> : <input className={inputCls} disabled placeholder="Pick a type" />}</Field>
        <Field label="Contact (optional)"><select className={inputCls} value={(f.contact_id as string) ?? ""} onChange={(e) => set("contact_id", e.target.value)} disabled={!brandForContacts}><option value="">None</option>{db!.contacts.filter((c) => c.brand_id === brandForContacts).map((c) => <option key={c.contact_id} value={c.contact_id}>{c.contact_name}</option>)}</select></Field>
        <Field label="Owner" required error={err.owner_id} hint={isLead ? undefined : "Members can only assign tasks to themselves"}><select className={inputCls} value={(f.owner_id as string) ?? ""} onChange={(e) => set("owner_id", e.target.value)} disabled={!isLead}><option value="">Select</option>{db!.team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></Field>
        <Field label="Due date" required error={err.due_date}><input type="date" className={inputCls} value={(f.due_date as string) ?? ""} onChange={(e) => set("due_date", e.target.value)} /></Field>
        <Field label="Priority"><select className={inputCls} value={f.priority as string} onChange={(e) => set("priority", e.target.value)}>{["High", "Medium", "Low"].map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Status"><select className={inputCls} value={f.status as string} onChange={(e) => set("status", e.target.value)}>{["To do", "In progress", "Done"].map((p) => <option key={p}>{p}</option>)}</select></Field>
      </div>
    </Modal>
  );
}

// ---------------- 12.3 Deal ----------------
function DealModal({ prefill, opportunity_id, onClose }: { prefill?: Record<string, unknown>; opportunity_id?: string; onClose: () => void }) {
  const { db, snap, user, act, isLead, canEditDeal } = useApp();
  const d = opportunity_id ? snap!.deals.find((x) => x.opportunity_id === opportunity_id) : undefined;
  const [f, setF] = useState<Record<string, unknown>>(() => d
    ? { brand_id: d.brand_id, primary_contact_id: d.primary_contact_id ?? "", sponsor_campaign_id: d.sponsor_campaign_id, support_type: d.support_type, stage: d.stage, proposed_value_inr: d.proposed, confirmed_value_inr: d.confirmed || d.proposed, owner_id: d.owner_id, note: "" }
    : { brand_id: "", primary_contact_id: "", sponsor_campaign_id: "", support_type: "cash", stage: "prospecting", proposed_value_inr: "", confirmed_value_inr: "", owner_id: user!.owner_id ?? "", note: "", ...(prefill ?? {}) });
  const [err, setErr] = useState<Record<string, string>>({});
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  useEffect(() => { if (!d && f.brand_id && !f.sponsor_campaign_id) { const l = snap!.lastIntByBrand.get(f.brand_id as string); if (l) set("sponsor_campaign_id", l.sponsor_campaign_id); } }, [f.brand_id, f.sponsor_campaign_id, d, snap]);
  const locked = d ? !canEditDeal(d.owner_id) : false;
  const save = async () => {
    const e: Record<string, string> = {};
    if (!f.brand_id) e.brand_id = "Required"; if (!f.sponsor_campaign_id) e.sponsor_campaign_id = "Required"; if (f.proposed_value_inr === "" || f.proposed_value_inr == null) e.proposed_value_inr = "Required";
    if (f.stage === "partner_confirmed" && (f.confirmed_value_inr === "" || f.confirmed_value_inr == null)) e.confirmed_value_inr = "Required when confirmed";
    if (!f.owner_id) e.owner_id = "Required";
    setErr(e); if (Object.keys(e).length) return;
    const r = d ? await act("update_deal", { opportunity_id, stage: f.stage, proposed_value_inr: f.proposed_value_inr, confirmed_value_inr: f.confirmed_value_inr, owner_id: f.owner_id, note: f.note }) : await act("create_deal", f, { toast: "Deal created." });
    if (r) onClose();
  };
  return (
    <Modal title={d ? `Edit deal — ${d.brand_name}` : "New deal"} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={locked}>Save</Btn></>}>
      {locked && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mb-3">This deal belongs to {d!.owner_name}. Members can only edit their own deals.</div>}
      {d && <div className="text-xs text-gray-500 mb-3">Every save adds a new opportunity history row; old values stay in history.</div>}
      <div className="grid grid-cols-2 gap-x-4">
        <Field label="Brand" required error={err.brand_id}>{d ? <input className={inputCls} disabled value={d.brand_name} /> : <SearchSelect value={f.brand_id as string} onChange={(v) => setF((p) => ({ ...p, brand_id: v, primary_contact_id: "", sponsor_campaign_id: "" }))} options={db!.brands.map((b) => ({ value: b.brand_id, label: b.brand_name }))} />}</Field>
        <Field label="Primary contact"><select className={inputCls} disabled={!!d} value={f.primary_contact_id as string} onChange={(e) => set("primary_contact_id", e.target.value)}><option value="">None</option>{db!.contacts.filter((c) => c.brand_id === f.brand_id).map((c) => <option key={c.contact_id} value={c.contact_id}>{c.contact_name}</option>)}</select></Field>
        <Field label="Source campaign" required error={err.sponsor_campaign_id}><select className={inputCls} disabled={!!d} value={f.sponsor_campaign_id as string} onChange={(e) => set("sponsor_campaign_id", e.target.value)}><option value="">Select</option>{db!.campaigns.map((c) => <option key={c.sponsor_campaign_id} value={c.sponsor_campaign_id}>{c.campaign_name}</option>)}</select></Field>
        <Field label="Support type"><select className={inputCls} disabled={!!d} value={f.support_type as string} onChange={(e) => set("support_type", e.target.value)}><option value="cash">Cash</option><option value="in_kind">In kind</option></select></Field>
        <Field label="Stage"><select className={inputCls} value={f.stage as string} onChange={(e) => set("stage", e.target.value)}>{STAGES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
        <Field label="Owner" required error={err.owner_id} hint={isLead ? undefined : "Only the lead can reassign"}><select className={inputCls} disabled={!isLead} value={f.owner_id as string} onChange={(e) => set("owner_id", e.target.value)}><option value="">Select</option>{db!.team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></Field>
        <Field label="Proposed value (Rs)" required error={err.proposed_value_inr}><input type="number" min={0} className={inputCls} value={f.proposed_value_inr as string} onChange={(e) => set("proposed_value_inr", e.target.value)} /></Field>
        <Field label="Confirmed value (Rs)" required={f.stage === "partner_confirmed"} error={err.confirmed_value_inr} hint="Reported value, not cash received"><input type="number" min={0} className={inputCls} disabled={f.stage !== "partner_confirmed"} value={f.stage === "partner_confirmed" ? (f.confirmed_value_inr as string) : ""} onChange={(e) => set("confirmed_value_inr", e.target.value)} /></Field>
      </div>
      <Field label="Note"><textarea rows={2} className={inputCls} value={f.note as string} onChange={(e) => set("note", e.target.value)} /></Field>
    </Modal>
  );
}

// stage move confirm (drag on pipeline / Move stage)
function MoveModal({ id, to, onClose }: { id: string; to: string; onClose: () => void }) {
  const { snap, act } = useApp();
  const d = snap!.deals.find((x) => x.opportunity_id === id)!;
  const [note, setNote] = useState(""); const [conf, setConf] = useState(String(d.proposed));
  const save = async () => {
    const r = await act("update_deal", { opportunity_id: id, stage: to, confirmed_value_inr: to === "partner_confirmed" ? Number(conf) : undefined, note: note || (["lost", "withdrawn"].includes(to) ? null : null) }, { toast: to === "partner_confirmed" ? `${d.brand_name} confirmed. Metrics updated.` : "Stage updated. Metrics updated." });
    if (r) onClose();
  };
  return (
    <Modal title="Move deal" width={460} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save}>Confirm</Btn></>}>
      <p className="text-sm mb-3">Move <b>{d.brand_name}</b> from <b>{label(d.stage)}</b> to <b>{label(to)}</b>?</p>
      {to === "partner_confirmed" && <Field label="Confirmed value (Rs)" required hint="Defaults to proposed value. Reported value, not cash received."><input type="number" className={inputCls} value={conf} onChange={(e) => setConf(e.target.value)} /></Field>}
      <Field label={["lost", "withdrawn"].includes(to) ? "Reason (optional; stored as a user note — the dataset has no loss reasons)" : "Note (optional)"}><textarea rows={2} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  );
}

// ---------------- 12.4 Campaign ----------------
function CampaignModal({ id, tab: initial, onClose }: { id?: string; tab?: "details" | "decision"; onClose: () => void }) {
  const { db, snap, user, act, isLead, asOf } = useApp();
  const c = id ? db!.campaigns.find((x) => x.sponsor_campaign_id === id) : undefined;
  const row = id ? snap!.campaignRows.find((r) => r.sponsor_campaign_id === id) : undefined;
  const [tab, setTab] = useState<"details" | "decision">(initial ?? "details");
  const [f, setF] = useState<Record<string, unknown>>(() => ({ campaign_name: c?.campaign_name ?? "", channel: c?.channel ?? "email", objective: c?.objective ?? "", audience: c?.audience ?? "", owner_id: c?.owner_id ?? user!.owner_id ?? "", planned_start_at: c?.planned_start_at?.slice(0, 10) ?? "", planned_end_at: c?.planned_end_at?.slice(0, 10) ?? "", status: row?.status ?? "Active" }));
  const [dec, setDec] = useState({ decision: "", reason: "" });
  const [err, setErr] = useState("");
  const canEdit = !c || isLead || c.owner_id === user!.owner_id;
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  const saveDetails = async () => {
    if (!f.campaign_name || !f.channel) { setErr("Name and channel are required"); return; }
    const payload = { ...f, planned_start_at: f.planned_start_at ? `${f.planned_start_at}T09:00:00+05:30` : null, planned_end_at: f.planned_end_at ? `${f.planned_end_at}T18:00:00+05:30` : null };
    const r = c ? await act("update_campaign", { ...payload, sponsor_campaign_id: id }) : await act("create_campaign", payload, { toast: "Campaign created." });
    if (r) onClose();
  };
  const saveDecision = async () => {
    if (!dec.decision || !dec.reason.trim()) { setErr("Decision and reason are required"); return; }
    const set_stopped = dec.decision === "Stop" ? confirm("Also set status to Stopped?") : false;
    const r = await act("record_decision", { sponsor_campaign_id: id, decision: dec.decision, reason: dec.reason, flag_at_time: row?.flag, set_stopped }, { toast: "Decision recorded." });
    if (r) onClose();
  };
  return (
    <Modal title={c ? c.campaign_name : "New campaign"} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn>{tab === "details" ? <Btn variant="primary" onClick={saveDetails} disabled={!canEdit}>Save</Btn> : <Btn variant="primary" onClick={saveDecision} disabled={!canEdit}>Record decision</Btn>}</>}>
      {c && <div className="flex gap-1 border-b mb-3">{(["details", "decision"] as const).map((t) => <button key={t} onClick={() => { setTab(t); setErr(""); }} className={cx("px-3 py-1.5 text-sm -mb-px border-b-2", tab === t ? "border-indigo-600 text-indigo-700" : "border-transparent text-gray-500")}>{t === "details" ? "Details" : "Decision"}</button>)}</div>}
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2 mb-3">Only the campaign owner ({row?.owner_name}) or the lead can change this campaign.</div>}
      {err && <div className="text-xs text-red-600 mb-2">{err}</div>}
      {tab === "details" ? (
        <div className="grid grid-cols-2 gap-x-4">
          <Field label="Name" required><input className={inputCls} value={f.campaign_name as string} onChange={(e) => set("campaign_name", e.target.value)} /></Field>
          <Field label="Channel" required><select className={inputCls} value={f.channel as string} onChange={(e) => set("channel", e.target.value)}>{["email", "introduction", "linkedin", "web_inbound", "event", "other"].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Objective"><input className={inputCls} value={f.objective as string} onChange={(e) => set("objective", e.target.value)} /></Field>
          <Field label="Audience"><input className={inputCls} value={f.audience as string} onChange={(e) => set("audience", e.target.value)} /></Field>
          <Field label="Owner" hint={isLead ? undefined : "Only the lead can reassign"}><select className={inputCls} disabled={!isLead} value={f.owner_id as string} onChange={(e) => set("owner_id", e.target.value)}>{db!.team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></Field>
          <Field label="Status"><select className={inputCls} value={f.status as string} onChange={(e) => set("status", e.target.value)}>{["Active", "Paused", "Stopped"].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Planned start"><input type="date" className={inputCls} value={f.planned_start_at as string} onChange={(e) => set("planned_start_at", e.target.value)} /></Field>
          <Field label="Planned end"><input type="date" className={inputCls} value={f.planned_end_at as string} onChange={(e) => set("planned_end_at", e.target.value)} /></Field>
        </div>
      ) : (
        <div>
          {row && <div className="bg-gray-50 border rounded-lg p-3 text-sm mb-3 space-y-1">
            <div>Current flag: <FlagChip flag={row.flag} /> <span className="text-gray-600">{row.flag_reason}</span></div>
            <div className="text-gray-600 tabular">Reached {row.brands_reached} brands · reply rate {pct(row.reply_rate)} (team {pct(snap!.teamReplyRate)}) · {row.deals_opened} deals · {row.confirmed} won of {row.finished} finished · win rate {pct(row.win_rate)} (team {pct(snap!.teamWinRate)}) · {inr(row.rs_won)} won</div>
          </div>}
          <Field label="Decision" required><div className="flex gap-1">{["Scale", "Change", "Stop", "Keep as is"].map((d) => <button key={d} type="button" onClick={() => setDec({ ...dec, decision: d })} className={cx("px-3 py-1 rounded-lg border text-sm", dec.decision === d ? "bg-indigo-600 text-white border-indigo-600" : "bg-white border-gray-300")}>{d}</button>)}</div></Field>
          <Field label="Reason" required><textarea rows={3} className={inputCls} value={dec.reason} onChange={(e) => setDec({ ...dec, reason: e.target.value })} /></Field>
          <div className="text-xs text-gray-500">Decided by {user!.name} · date {fdate(asOf)} (auto)</div>
        </div>
      )}
    </Modal>
  );
}

// ---------------- small modals ----------------
function BrandModal({ onClose }: { onClose: () => void }) {
  const { db, user, act, isLead } = useApp();
  const [f, setF] = useState({ brand_name: "", industry: "", owner_id: user!.owner_id ?? "" });
  const industries = [...new Set(db!.brands.map((b) => b.industry))].sort();
  const dup = !!f.brand_name.trim() && db!.brands.some((b) => b.brand_name.trim().toLowerCase() === f.brand_name.trim().toLowerCase());
  const save = async () => { if (!f.brand_name || !f.industry || !f.owner_id || dup) return; if (await act("add_brand", f, { toast: "Brand added." })) onClose(); };
  return (
    <Modal title="New brand" width={480} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={!f.brand_name || !f.industry || !f.owner_id || dup}>Save</Btn></>}>
      <Field label="Name" required error={dup ? "This brand already exists." : undefined}><AutoInput value={f.brand_name} onChange={(v) => setF({ ...f, brand_name: v })} suggestions={db!.brands.map((b) => b.brand_name)} autoFocus /></Field>
      <Field label="Industry" required><AutoInput value={f.industry} onChange={(v) => setF({ ...f, industry: v })} suggestions={industries} /></Field>
      <Field label="Owner" required><select className={inputCls} disabled={!isLead} value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value })}><option value="">Select</option>{db!.team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></Field>
    </Modal>
  );
}
function ContactModal({ brand_id, onClose }: { brand_id: string; onClose: () => void }) {
  const { act, db } = useApp();
  const [f, setF] = useState<ContactDraft>(emptyContact);
  const save = async () => { if (await act("add_contact", { ...f, brand_id }, { toast: "Contact added." })) onClose(); };
  return (
    <Modal title={`Add contact — ${db!.brands.find((b) => b.brand_id === brand_id)?.brand_name}`} width={560} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={save} disabled={!f.contact_name || !f.job_title}>Save</Btn></>}>
      <Field label="Name" required><input className={inputCls} value={f.contact_name} onChange={(e) => setF({ ...f, contact_name: e.target.value })} /></Field>
      <Field label="Job title" required><AutoInput value={f.job_title} onChange={(v) => setF({ ...f, job_title: v })} suggestions={[...new Set(db!.contacts.map((c) => c.job_title))]} /></Field>
      <ContactDetailFields c={f} set={setF} />
    </Modal>
  );
}
function StatusModal({ brand_id, status, prompt, onClose }: { brand_id: string; status?: string; prompt?: string; onClose: () => void }) {
  const { act, snap } = useApp();
  const cur = snap!.statusOf(brand_id);
  const [s, setS] = useState(status ?? cur);
  const [reason, setReason] = useState("");
  const save = async () => { if (!reason.trim()) return; if (await act("change_brand_status", { brand_id, status: s, reason }, { toast: "Status updated. Metrics updated." })) onClose(); };
  return (
    <Modal title={prompt ? "Qualify brand?" : "Change qualification status"} width={460} onClose={onClose} footer={<><Btn onClick={onClose}>{prompt ? "Not now" : "Cancel"}</Btn><Btn variant="primary" onClick={save} disabled={!reason.trim()}>{prompt ? "Yes, mark qualified" : "Save"}</Btn></>}>
      {prompt && <p className="text-sm mb-3">{prompt} <span className="text-gray-500">A positive reply alone does not establish qualification, so give the fit reason.</span></p>}
      <div className="text-xs text-gray-500 mb-2">Current status: {label(cur)}</div>
      {!prompt && <Field label="New status" required><select className={inputCls} value={s} onChange={(e) => setS(e.target.value)}>{["unreviewed", "engaged", "qualified", "unqualified", "dormant"].map((x) => <option key={x} value={x}>{label(x)}</option>)}</select></Field>}
      <Field label="Reason" required><textarea rows={2} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  );
}
function DismissModal({ item_key, onClose }: { item_key: string; onClose: () => void }) {
  const { act } = useApp();
  const [reason, setReason] = useState("");
  return (
    <Modal title="Dismiss attention item" width={440} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" disabled={!reason.trim()} onClick={async () => { if (await act("dismiss_item", { item_key, reason }, { toast: "Item dismissed." })) onClose(); }}>Dismiss</Btn></>}>
      <Field label="Reason" required><textarea rows={2} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  );
}
function ReassignModal({ owner_id, onClose }: { owner_id: string; onClose: () => void }) {
  const { snap, db, act } = useApp();
  const deals = snap!.open.filter((d) => d.owner_id === owner_id);
  const tasks = db!.tasks.filter((t) => t.owner_id === owner_id && t.status !== "Done");
  const team = db!.team;
  return (
    <Modal title={`Reassign work — ${snap!.teamName(owner_id)}`} onClose={onClose} footer={<Btn onClick={onClose}>Done</Btn>}>
      <h4 className="text-sm font-semibold mb-2">Open deals ({deals.length})</h4>
      <div className="space-y-1 mb-4">{deals.map((d) => <div key={d.opportunity_id} className="flex items-center justify-between text-sm border-b py-1"><span>{d.brand_name} <span className="text-gray-400">{label(d.stage)} · {inr(d.proposed)}</span></span><select className="border rounded px-1 py-0.5 text-sm" value={d.owner_id} onChange={(e) => act("update_deal", { opportunity_id: d.opportunity_id, owner_id: e.target.value, note: "Reassigned by lead" }, { toast: "Deal reassigned." })}>{team.map((t) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></div>)}{!deals.length && <div className="text-sm text-gray-400">None</div>}</div>
      <h4 className="text-sm font-semibold mb-2">Open tasks ({tasks.length})</h4>
      <div className="space-y-1">{tasks.map((t) => <div key={t.task_id} className="flex items-center justify-between text-sm border-b py-1"><span>{t.title}</span><select className="border rounded px-1 py-0.5 text-sm" value={t.owner_id} onChange={(e) => act("update_task", { task_id: t.task_id, owner_id: e.target.value }, { toast: "Task reassigned." })}>{team.map((m) => <option key={m.owner_id} value={m.owner_id}>{m.owner_name}</option>)}</select></div>)}{!tasks.length && <div className="text-sm text-gray-400">None</div>}</div>
    </Modal>
  );
}
function SettingsModal({ onClose }: { onClose: () => void }) {
  const { db, act } = useApp();
  const [s, setS] = useState({ ...db!.settings });
  const rows: [keyof typeof s, string][] = [["stall_days", "Stalled deal: days in stage above"], ["hot_lead_days", "Hot lead not followed up: days after positive reply"], ["overload_factor", "Owner overloaded: × team average"], ["min_finished_deals", "Campaign flags: minimum deals to judge"]];
  return (
    <Modal title="Attention thresholds" width={480} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" onClick={async () => { if (await act("update_settings", s)) onClose(); }}>Save</Btn></>}>
      {rows.map(([k, l]) => <Field key={k} label={l}><input type="number" step="0.1" className={inputCls} value={s[k]} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} /></Field>)}
      <p className="text-xs text-gray-500">Median days to confirm in the original data is 10, which is why the stall default is 10.</p>
    </Modal>
  );
}
export function DataNotesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Data notes" onClose={onClose} footer={<Btn onClick={onClose}>Close</Btn>}>
      <div className="text-sm space-y-3">
        <section><h4 className="font-semibold mb-1">Source</h4><p>Sponsor Dataset for CampusFest 2025, a fictional two-day event on 12–13 Apr 2025 (Mumbai in this app). Records cover 15 Jan to 20 Apr 2025. All brands and people are synthetic.</p></section>
        <section><h4 className="font-semibold mb-1">Cleaning rules applied</h4><ul className="list-disc pl-5 space-y-0.5">
          <li>Exact duplicate rows removed by stable ID (import retries): 3 interactions, 1 qualification row, 2 opportunity history rows.</li>
          <li>Each as-of date means end of that day in IST (23:59:59 +05:30). Records dated after it are excluded from every number.</li>
          <li>History tables are full-state versions: the latest version on or before the as-of date is used per brand and per deal. Versions are never summed.</li>
          <li>Outreach attempts, contacts, responding brands, qualified brands and confirmed partnerships are different populations; funnels count distinct brands.</li>
          <li>Qualification and deal stage are separate records. A positive reply is not qualification.</li>
          <li>Deal metrics by campaign use the deal's originating campaign. Deal owner = latest history row; brand owner = brands sheet.</li>
          <li>One deal (O006) was confirmed on 25 Feb and withdrawn on 20 Mar; it counts as confirmed only on dates when that was its latest stage, and shows as "Reverted" afterwards.</li>
        </ul></section>
        <section><h4 className="font-semibold mb-1">What the data cannot answer</h4><ul className="list-disc pl-5 space-y-0.5">
          <li><b>Cash received.</b> Confirmed value is a reported amount, not proof of bank receipt.</li>
          <li><b>Spend / cost per sponsor / ROI.</b> No spend or hours are recorded; "effort" is measured as brands reached.</li>
          <li><b>Loss reasons.</b> The dataset has none; reasons typed in this app are user notes.</li>
          <li><b>Causal effect of activations.</b> An activation links a sponsor to an attendee campaign; it is an association, not proof of extra attendance.</li>
        </ul></section>
        <section><h4 className="font-semibold mb-1">App-entered data</h4><p>Every record carries a source tag: <Chip>original</Chip> from the dataset, <Chip color="indigo">user</Chip> entered in the app. The lead can reset to the original data at any time. New records are stamped with the selected as-of date and the current IST time.</p></section>
      </div>
    </Modal>
  );
}
export { OPEN_STAGES };
