"use client";
import { use, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { Card, PageHeader, Btn, StatusChip, StageChip, Chip, Empty, ContactLink, PriorityChip, cx } from "@/components/ui";
import { Timeline } from "@/components/Drawers";
import { taskBucket } from "@/lib/calc";
import { inr, fdate, label, ago } from "@/lib/format";

export default function BrandDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { snap, db, openModal, askAI, href, act, openDrawer, asOf, setPageContext } = useApp();
  const router = useRouter();
  const s = snap!;
  const b = s.brandRows.find((x) => x.brand_id === id);
  useEffect(() => { setPageContext(b ? `Brand ${b.brand_name} (${id})` : ""); return () => setPageContext(""); }, [b, id, setPageContext]);
  if (!b) return <Empty text={db!.brands.some((x) => x.brand_id === id) ? "This brand was added after the selected as-of date." : "Brand not found."} />;
  const contacts = db!.contacts.filter((c) => c.brand_id === id && c.created_at <= s.end);
  const deals = s.deals.filter((d) => d.brand_id === id);
  const quals = db!.qualification.filter((q) => q.brand_id === id && q.effective_at <= s.end).sort((a, c) => (a.effective_at < c.effective_at ? 1 : -1));
  const dealIds = deals.map((d) => d.opportunity_id);
  const tasks = db!.tasks.filter((t) => t.status !== "Done" && ((t.linked_type === "brand" && t.linked_id === id) || (t.linked_type === "deal" && dealIds.includes(t.linked_id ?? ""))));
  const nextFollow = s.followUps.filter((f) => f.interaction.brand_id === id).sort((a, c) => (a.next_contact_date < c.next_contact_date ? -1 : 1))[0];
  const deal = deals.find((d) => d.opportunity_id === b.deal_id);

  return (
    <div>
      <PageHeader crumbs={[{ href: "/brands", label: "Brands" }]} title={<span className="flex items-center gap-2">{b.brand_name} <Chip>{b.industry}</Chip><StatusChip status={b.status} />{b.do_not_contact && <Chip color="black">Has opt-out</Chip>}</span>} sub={<>Owner {b.owner_name}{b.status_reason ? ` · ${b.status_reason}` : ""}</>}
        right={<>
          <Btn variant="primary" onClick={() => openModal({ type: "log", prefill: { brand_id: id } })}>Log interaction</Btn>
          <Btn onClick={() => openModal({ type: "task", prefill: { linked_type: "brand", linked_id: id, title: `Follow up ${b.brand_name}` } })}>+ Task</Btn>
          <select value="" onChange={(e) => e.target.value && openModal({ type: "status", brand_id: id, status: e.target.value })} className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white"><option value="">Change status…</option>{["unreviewed", "engaged", "qualified", "unqualified", "dormant"].filter((x) => x !== b.status).map((x) => <option key={x} value={x}>{label(x)}</option>)}</select>
          {deal ? <Btn onClick={() => router.push(href(`/deals/${deal.opportunity_id}`))}>Open deal</Btn> : <Btn onClick={() => openModal({ type: "deal", prefill: { brand_id: id, owner_id: b.owner_id } })}>+ Create deal</Btn>}
          <Btn onClick={() => askAI(`Summarise ${b.brand_name} (${id}) and tell me what we should do next.`)}>✦ Ask AI about this brand</Btn>
        </>} />
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2" title="Interaction timeline"><Timeline brand_id={id} /></Card>
        <div className="space-y-4">
          <Card title={`Contacts (${contacts.length})`} right={<Btn size="sm" onClick={() => openModal({ type: "contact_add", brand_id: id })}>+ Add contact</Btn>}>
            <ul className="space-y-2">{contacts.map((c) => {
              const last = s.lastIntByContact.get(c.contact_id); const opted = s.optedOut.has(c.contact_id) || !!c.do_not_contact;
              return <li key={c.contact_id} className="border rounded-lg p-2 text-sm"><div className="flex items-center justify-between"><ContactLink id={c.contact_id} />{opted && <Chip color="black">Do not contact</Chip>}</div><div className="text-xs text-gray-500">{c.job_title} · last touch {last ? `${fdate(last.occurred_at)} (${ago(last.occurred_at, asOf)})` : "never"}</div>
                <div className="flex gap-1 mt-1.5"><Btn size="sm" disabled={opted} onClick={() => openModal({ type: "log", prefill: { brand_id: id, contact_id: c.contact_id } })}>Log interaction</Btn><Btn size="sm" onClick={() => openModal({ type: "task", prefill: { linked_type: "brand", linked_id: id, contact_id: c.contact_id, title: `Follow up with ${c.contact_name}` } })}>+ Task</Btn></div></li>;
            })}</ul>
          </Card>
          <Card title="Deal">{deals.length ? deals.map((d) => <div key={d.opportunity_id} className="text-sm space-y-1 border-b last:border-0 pb-2 mb-2"><div className="flex items-center justify-between"><button className="text-indigo-700 hover:underline" onClick={() => router.push(href(`/deals/${d.opportunity_id}`))}>{d.opportunity_name}</button><StageChip stage={d.stage} /></div><div className="text-gray-600 tabular">{inr(d.stage === "partner_confirmed" ? d.confirmed : d.proposed)} · {d.owner_name} · <span className={cx(d.stalled && "text-red-600")}>{d.days_in_stage} days in stage</span></div></div>) : <Empty text="No deal for this brand." action={<Btn size="sm" onClick={() => openModal({ type: "deal", prefill: { brand_id: id, owner_id: b.owner_id } })}>+ Create deal</Btn>} />}</Card>
          <Card title="Next step">{nextFollow ? <div className="text-sm"><div>Next contact <b className={cx(nextFollow.next_contact_date < asOf && "text-red-600")}>{fdate(nextFollow.next_contact_date)}</b> — {nextFollow.next_action ?? "—"}</div><Btn size="sm" className="mt-2" onClick={() => { const d = prompt("New next contact date (YYYY-MM-DD)", nextFollow.next_contact_date); if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) act("reschedule_follow_up", { interaction_id: nextFollow.interaction.interaction_id, next_contact_date: d }, { toast: "Rescheduled." }); }}>Reschedule</Btn></div> : <div className="text-sm text-gray-400">No follow-up scheduled. Log an interaction with a next contact date to set one.</div>}</Card>
          <Card title="Qualification history"><ul className="space-y-2">{quals.map((q) => <li key={q.history_id} className="text-sm"><div className="flex items-center gap-2"><StatusChip status={q.qualification_status} /><span className="text-xs text-gray-500">{fdate(q.effective_at)}</span>{q.source === "user" && <Chip color="violet">user</Chip>}</div><div className="text-xs text-gray-600 mt-0.5">{q.reason}</div></li>)}</ul></Card>
          <Card title={`Open tasks (${tasks.length})`}>{tasks.length ? <ul className="space-y-1.5">{tasks.map((t) => <li key={t.task_id} className="text-sm flex items-center gap-2"><input type="checkbox" onChange={() => act("update_task", { task_id: t.task_id, status: "Done" }, { toast: "Task done" })} /><button className="flex-1 text-left hover:underline" onClick={() => openDrawer({ type: "task", id: t.task_id })}>{t.title}</button><span className={cx("text-xs", taskBucket(t, asOf) === "Overdue" && "text-red-600")}>{fdate(t.due_date)}</span><PriorityChip p={t.priority} /></li>)}</ul> : <div className="text-sm text-gray-400">No open tasks.</div>}</Card>
        </div>
      </div>
    </div>
  );
}
