"use client";
import { use, useEffect, useState } from "react";
import { useApp } from "@/components/AppContext";
import { Card, PageHeader, Btn, BrandLink, CampaignLink, ContactLink, StageChip, Chip, DataTable, Empty, inputCls, PriorityChip, cx } from "@/components/ui";
import { Timeline } from "@/components/Drawers";
import { STAGES, taskBucket } from "@/lib/calc";
import { inr, fdate, ftime, label, pct } from "@/lib/format";

const PROGRESS = ["prospecting", "contacted", "proposal_sent", "negotiating", "partner_confirmed"];

export default function DealDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { snap, db, openModal, askAI, canEditDeal, act, setPageContext, openDrawer, asOf } = useApp();
  const [note, setNote] = useState("");
  const d = snap!.deals.find((x) => x.opportunity_id === id);
  useEffect(() => { setPageContext(d ? `Deal ${d.opportunity_name} (${id})` : ""); return () => setPageContext(""); }, [d, id, setPageContext]);
  const opp = db!.opportunities.find((o) => o.opportunity_id === id);
  if (!opp) return <Empty text="Deal not found." />;
  if (!d) return <Empty text={`This deal was created on ${fdate(opp.created_at)}, after the selected as-of date.`} />;
  const camp = snap!.campaignRows.find((c) => c.sponsor_campaign_id === d.sponsor_campaign_id);
  const proj = snap!.projectionRows.find((p) => p.opportunity_id === id);
  const tasks = db!.tasks.filter((t) => t.linked_type === "deal" && t.linked_id === id);
  const notes = db!.dealNotes.filter((n) => n.opportunity_id === id).reverse();
  const activation = snap!.activations.find((a) => a.opportunity_id === id);
  const editable = canEditDeal(d.owner_id);
  const median = snap!.kpis.median_days_to_confirm ?? 10;
  const userName = (uid: string) => db!.users.find((u) => u.user_id === uid)?.name ?? uid;
  const value = d.stage === "partner_confirmed" ? d.confirmed : d.proposed;

  return (
    <div>
      <PageHeader crumbs={[{ href: "/pipeline", label: "Pipeline" }]} title={<span className="flex items-center gap-2">{d.opportunity_name} <StageChip stage={d.stage} />{d.reverted && <Chip color="amber">Reverted</Chip>}</span>} sub={<span className="tabular">{inr(value)} · {d.support_type === "in_kind" ? "In kind" : "Cash"} · owner {d.owner_name}</span>}
        right={<>
          <Btn onClick={() => openModal({ type: "deal", opportunity_id: id })} disabled={!editable}>Edit deal</Btn>
          <select disabled={!editable} value="" onChange={(e) => e.target.value && openModal({ type: "move", opportunity_id: id, to: e.target.value })} className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white" title={editable ? "" : "Only the owner or lead can move this deal"}><option value="">Move stage…</option>{STAGES.filter((s) => s !== d.stage).map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          <Btn onClick={() => openModal({ type: "task", prefill: { linked_type: "deal", linked_id: id, contact_id: d.primary_contact_id, title: `Follow up ${d.brand_name} deal` } })}>+ Task</Btn>
          <Btn onClick={() => openModal({ type: "log", prefill: { brand_id: d.brand_id, contact_id: d.primary_contact_id, sponsor_campaign_id: d.sponsor_campaign_id } })}>Log interaction</Btn>
          <Btn variant="primary" onClick={() => askAI(`What is the status of the ${d.opportunity_name} deal (${id}) and what should we do next?`)}>✦ Ask AI about this deal</Btn>
        </>} />
      {!editable && <div className="text-xs text-gray-500 mb-3">🔒 Read only for you — this deal is owned by {d.owner_name}.</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <Card title="Stage progress">
            <div className="flex items-center">
              {PROGRESS.map((st, i) => {
                const reached = d.stage_dates[st]; const current = d.stage === st;
                return (
                  <div key={st} className="flex-1 flex flex-col items-center relative">
                    {i > 0 && <div className={cx("absolute top-3 right-1/2 w-full h-0.5", reached ? "bg-indigo-500" : "bg-gray-200")} />}
                    <div className={cx("relative z-10 w-6 h-6 rounded-full border-2 flex items-center justify-center text-[10px]", current ? "bg-indigo-600 border-indigo-600 text-white" : reached ? "bg-indigo-100 border-indigo-500 text-indigo-700" : "bg-white border-gray-300")}>{i + 1}</div>
                    <div className={cx("text-xs mt-1", current && "font-semibold")}>{st === "partner_confirmed" ? "Confirmed" : label(st)}</div>
                    <div className="text-[11px] text-gray-500">{reached ? fdate(reached) : "—"}</div>
                  </div>
                );
              })}
            </div>
            {["lost", "withdrawn"].includes(d.stage) && <div className="text-sm text-red-700 mt-3">Deal {d.stage} on {fdate(d.last_change)}.{d.reverted ? " It was confirmed earlier, so it is marked Reverted." : ""}</div>}
          </Card>
          <Card title="Details">
            <dl className="grid grid-cols-2 md:grid-cols-4 gap-y-3 gap-x-4 text-sm">
              <div><dt className="text-xs text-gray-500">Brand</dt><dd><BrandLink id={d.brand_id} name={d.brand_name} /></dd></div>
              <div><dt className="text-xs text-gray-500">Primary contact</dt><dd><ContactLink id={d.primary_contact_id} /></dd></div>
              <div><dt className="text-xs text-gray-500">Source campaign</dt><dd><CampaignLink id={d.sponsor_campaign_id} /></dd></div>
              <div><dt className="text-xs text-gray-500">Support type</dt><dd>{d.support_type === "in_kind" ? "In kind" : "Cash"}</dd></div>
              <div><dt className="text-xs text-gray-500">Owner</dt><dd>{d.owner_name}</dd></div>
              <div><dt className="text-xs text-gray-500">Created</dt><dd>{fdate(d.created_at)}</dd></div>
              <div><dt className="text-xs text-gray-500">Proposed value</dt><dd className="tabular">{inr(d.proposed)}</dd></div>
              <div><dt className="text-xs text-gray-500">Confirmed value</dt><dd className="tabular">{d.stage === "partner_confirmed" ? inr(d.confirmed) : "—"}</dd></div>
            </dl>
          </Card>
          <Card title="Stage history">
            <DataTable rows={[...d.history].reverse()} rowKey={(h) => h.history_id} pageSize={10}
              cols={[
                { key: "date", label: "Date", render: (h) => ftime(h.effective_at) },
                { key: "stage", label: "Stage", render: (h) => <StageChip stage={h.stage} /> },
                { key: "p", label: "Proposed", render: (h) => <span className="tabular">{inr(h.proposed_value_inr)}</span> },
                { key: "c", label: "Confirmed", render: (h) => <span className="tabular">{h.confirmed_value_inr ? inr(h.confirmed_value_inr) : "—"}</span> },
                { key: "o", label: "Owner", render: (h) => snap!.teamName(h.owner_id) },
                { key: "s", label: "Source", render: (h) => <Chip color={h.source === "user" ? "violet" : "gray"}>{h.source ?? "original"}</Chip> },
                { key: "n", label: "Note", render: (h) => <span className="text-xs text-gray-600">{h.note ?? ""}</span> },
              ]} />
          </Card>
          <Card title="Interactions with this brand"><Timeline brand_id={d.brand_id} /></Card>
        </div>
        <div className="space-y-4">
          <Card title="Deal health">
            <div className="text-sm space-y-2">
              <div>Days in current stage: <b className={cx(d.stalled && "text-red-600")}>{d.days_in_stage}</b> <span className="text-gray-500">vs median {median} days to confirm</span>{d.stalled && <Chip color="red" className="ml-1">Stalled</Chip>}</div>
              <div>Source campaign confirmation rate: <b>{pct(camp?.win_rate)}</b> <span className="text-gray-500">({camp?.confirmed} of {camp?.finished} finished)</span></div>
              {proj ? <div>Projected chance: <b>{pct(proj.rate)}</b> <span className="text-gray-500">(based on source campaign{proj.low_data ? "; low data" : ""})</span></div> : <div className="text-gray-500">Deal is finished; no projection.</div>}
            </div>
          </Card>
          <Card title={`Tasks (${tasks.filter((t) => t.status !== "Done").length} open)`} right={<Btn size="sm" onClick={() => openModal({ type: "task", prefill: { linked_type: "deal", linked_id: id, title: `Follow up ${d.brand_name} deal` } })}>+ Task</Btn>}>
            {tasks.length ? <ul className="space-y-1.5">{tasks.map((t) => <li key={t.task_id} className="text-sm flex items-center gap-2"><input type="checkbox" checked={t.status === "Done"} onChange={() => act("update_task", { task_id: t.task_id, status: t.status === "Done" ? "To do" : "Done" }, { toast: t.status === "Done" ? "Task reopened" : "Task done" })} /><button className={cx("flex-1 text-left hover:underline", t.status === "Done" && "line-through text-gray-400")} onClick={() => openDrawer({ type: "task", id: t.task_id })}>{t.title}</button><span className={cx("text-xs", taskBucket(t, asOf) === "Overdue" && "text-red-600")}>{fdate(t.due_date)}</span><PriorityChip p={t.priority} /></li>)}</ul> : <Empty text="No tasks for this deal." />}
          </Card>
          <Card title="Activation">{activation ? <div className="text-sm"><Chip color="violet">{activation.attendee_campaign_name}</Chip><div className="text-xs text-gray-500 mt-1">Linked {fdate(activation.linked_at)}. Association only, not proof of extra attendance.</div></div> : <div className="text-sm text-gray-400">No attendee-campaign activation linked.</div>}</Card>
          <Card title="Notes">
            <div className="flex gap-2 mb-3"><input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="Add a note" /><Btn size="sm" disabled={!note.trim()} onClick={async () => { if (await act("add_deal_note", { opportunity_id: id, text: note }, { toast: "Note added." })) setNote(""); }}>Add</Btn></div>
            <ul className="space-y-2">{notes.map((n) => <li key={n.note_id} className="text-sm border rounded p-2"><div className="text-xs text-gray-500">{userName(n.author_id)} · {ftime(n.created_at)}</div>{n.text}</li>)}{!notes.length && <li className="text-sm text-gray-400">No notes yet.</li>}</ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
