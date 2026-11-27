"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { useAttention } from "@/components/AppShell";
import { Card, Metric, PageHeader, Btn, Tabs, PriorityChip, BrandLink, ContactLink, DealLink, CampaignLink, StageChip, Menu, Empty, Chip, Select, cx } from "@/components/ui";
import { taskBucket, activityFeed, addDays, daysBetween } from "@/lib/calc";
import { inr, inrShort, pct, fdate, ftime, ago } from "@/lib/format";
import { FixButtons } from "@/components/FixButtons";

export default function MyWork() {
  const { snap, db, user, asOf, isLead, viewing, setViewing, myOwner, openModal, act, openDrawer, href } = useApp();
  const router = useRouter();
  const s = snap!;
  const [tab, setTab] = useState("overdue");
  const [fading, setFading] = useState<Set<string>>(new Set());
  const mine = <T extends { owner_id?: string | null }>(x: T) => !myOwner || x.owner_id === myOwner;
  const myDeals = s.deals.filter(mine);
  const conf = myDeals.filter((d) => d.stage === "partner_confirmed");
  const open = myDeals.filter((d) => ["prospecting", "contacted", "proposal_sent", "negotiating"].includes(d.stage));
  const tasks = db!.tasks.filter((t) => t.status !== "Done" && mine(t));
  const overdueTasks = tasks.filter((t) => taskBucket(t, asOf) === "Overdue");
  const myFollow = s.followUps.filter((f) => !myOwner || f.interaction.owner_id === myOwner);
  const overdueFollow = myFollow.filter((f) => f.next_contact_date < asOf);
  const dueToday = tasks.filter((t) => t.due_date === asOf).length + myFollow.filter((f) => f.next_contact_date === asOf).length;
  const shown = tasks.filter((t) => { const b = taskBucket(t, asOf); return tab === "overdue" ? b === "Overdue" : tab === "today" ? b === "Today" : tab === "week" ? ["Today", "This week"].includes(b) : true; }).sort((a, b) => ((a.due_date ?? "9") < (b.due_date ?? "9") ? -1 : 1));
  const hour = +new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(11, 13);
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const who = isLead ? (viewing ? s.teamName(viewing).split(" ")[0] : user!.name.split(" ")[0]) : user!.name.split(" ")[0];

  const contactToday = useMemo(() => {
    const out: { contact_id: string; brand_id: string; reason: string; last?: (typeof s.interactions)[number]; overdue: boolean }[] = [];
    for (const f of myFollow.filter((f) => f.next_contact_date <= asOf)) out.push({ contact_id: f.interaction.contact_id, brand_id: f.interaction.brand_id, reason: `Follow-up due ${fdate(f.next_contact_date).slice(0, 6)}`, last: s.lastIntByContact.get(f.interaction.contact_id), overdue: f.next_contact_date < asOf });
    for (const h of s.hotLeads.filter((h) => !myOwner || h.owner_id === myOwner)) if (!out.some((o) => o.contact_id === h.contact_id)) out.push({ contact_id: h.contact_id, brand_id: h.brand_id, reason: "Replied positive, no meeting yet", last: s.lastIntByContact.get(h.contact_id), overdue: true });
    return out.filter((o) => !s.optedOut.has(o.contact_id));
  }, [myFollow, s, asOf, myOwner]);
  const attention = useAttention().filter((i) => !myOwner || i.owner_id === myOwner).slice(0, 5);
  const feed = activityFeed(s, { owner: myOwner ?? undefined, limit: 10 });
  const teamConf = s.confirmed.length;
  const done = async (id: string) => { setFading(new Set(fading).add(id)); await act("update_task", { task_id: id, status: "Done" }, { toast: "Task done" }); };
  const nextTask = (id: string) => db!.tasks.filter((t) => t.linked_type === "deal" && t.linked_id === id && t.status !== "Done" && t.due_date).sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1))[0];
  const me = myOwner ? `&owner=${myOwner}` : "";

  return (
    <div>
      <PageHeader title={`${greet}, ${who}`} sub={`Here is ${isLead && !viewing ? "the team's" : "your"} work as of ${fdate(asOf)}`} right={<>
        {isLead && <label className="text-sm flex items-center gap-1">Viewing <Select value={viewing} onChange={setViewing} placeholder="All team" options={db!.team.map((t) => ({ value: t.owner_id, label: t.owner_name }))} /></label>}
        <Btn variant="primary" onClick={() => openModal({ type: "log" })}>+ Log interaction</Btn><Btn onClick={() => openModal({ type: "task" })}>+ Task</Btn>
      </>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Metric label={myOwner ? "My confirmed deals" : "Team confirmed deals"} value={conf.length} sub={`${pct(teamConf ? conf.length / teamConf : null)} of team total (${teamConf})`} formula="Deals I own (latest history owner) whose latest stage is partner_confirmed" onClick={() => router.push(href(`/pipeline?stage=partner_confirmed&view=table${me}`))} />
        <Metric label="Confirmed value" value={inrShort(conf.reduce((a, d) => a + d.confirmed, 0))} sub={`Avg deal ${inr(conf.length ? Math.round(conf.reduce((a, d) => a + d.confirmed, 0) / conf.length) : null)}`} formula="Sum of confirmed value on these deals (reported, not cash)" onClick={() => router.push(href(`/pipeline?stage=partner_confirmed&view=table${me}`))} />
        <Metric label="Open deals" value={<>{open.length} <span className="text-base font-normal text-gray-500">· {inrShort(open.reduce((a, d) => a + d.proposed, 0))}</span></>} sub={open.some((d) => d.stalled) ? <span className="text-red-600">{open.filter((d) => d.stalled).length} stalled</span> : "none stalled"} formula={`Open stages; stalled = more than ${s.settings.stall_days} days in stage`} onClick={() => router.push(href(`/pipeline?stage=open&view=table${me}`))} />
        <Metric label="Overdue" value={overdueTasks.length + overdueFollow.length} tone={overdueTasks.length + overdueFollow.length ? "red" : "green"} sub={`${overdueTasks.length} tasks · ${overdueFollow.length} follow-ups · ${dueToday} due today`} formula="Open tasks due before the as-of date + logged next-contact dates passed with no later interaction" onClick={() => router.push(href(`/tasks?tab=overdue${me}`))} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3 space-y-4">
          <Card title="My tasks" right={<button className="text-indigo-700 text-sm hover:underline" onClick={() => router.push(href(`/tasks?tab=${myOwner ? "all" : "all"}${me}`))}>View all my tasks</button>}>
            <Tabs tabs={[{ key: "overdue", label: `Overdue (${tasks.filter((t) => taskBucket(t, asOf) === "Overdue").length})` }, { key: "today", label: "Today" }, { key: "week", label: "This week" }, { key: "all", label: `All open (${tasks.length})` }]} value={tab} onChange={setTab} />
            {shown.length ? <ul className="divide-y">{shown.map((t) => (
              <li key={t.task_id} className={cx("py-2 flex items-start gap-2 text-sm transition-opacity duration-500", fading.has(t.task_id) && "opacity-0")}>
                <input type="checkbox" className="mt-1" onChange={() => done(t.task_id)} />
                <div className="flex-1 min-w-0">
                  <button className="font-medium hover:underline text-left" onClick={() => openModal({ type: "task", task_id: t.task_id })}>{t.title}</button>
                  <div className="flex flex-wrap gap-2 text-xs text-gray-500 mt-0.5">{t.linked_type === "brand" && t.linked_id && <BrandLink id={t.linked_id} />}{t.contact_id && <ContactLink id={t.contact_id} />}{t.linked_type === "deal" && t.linked_id && <Chip color="indigo"><DealLink id={t.linked_id} className="text-indigo-700" /></Chip>}{t.linked_type === "campaign" && t.linked_id && <Chip color="indigo"><CampaignLink id={t.linked_id} /></Chip>}</div>
                </div>
                <span className={cx("text-xs whitespace-nowrap", taskBucket(t, asOf) === "Overdue" && "text-red-600 font-medium")}>{fdate(t.due_date)}</span>
                <PriorityChip p={t.priority} />
                <span title={`Source: ${t.source}`} className="text-xs">{({ manual: "Manual", interaction: "Log", ai: "AI", attention: "Alert" } as Record<string, string>)[t.source] ?? "•"}</span>
                <Menu items={[{ label: "Edit", onClick: () => openModal({ type: "task", task_id: t.task_id }) }, { label: "Change due date", onClick: () => { const d = prompt("New due date (YYYY-MM-DD)", t.due_date ?? asOf); if (d) act("update_task", { task_id: t.task_id, due_date: d }); } }, { label: "Reassign", hidden: !isLead, onClick: () => openDrawer({ type: "task", id: t.task_id }) }, { label: "Delete", danger: true, onClick: () => confirm("Delete task?") && act("delete_task", { task_id: t.task_id }, { toast: "Task deleted." }) }]} />
              </li>))}</ul> : <Empty text={tab === "overdue" ? "Nothing overdue." : "No tasks due."} action={<Btn size="sm" onClick={() => openModal({ type: "task" })}>+ Task</Btn>} />}
          </Card>
          <Card title={`Who to contact today (${contactToday.length})`}>
            {contactToday.length ? <ul className="divide-y">{contactToday.map((c) => { const ct = db!.contacts.find((x) => x.contact_id === c.contact_id); return (
              <li key={c.contact_id + c.reason} className="py-2 flex items-start gap-3 text-sm">
                <div className="flex-1 min-w-0">
                  <div><ContactLink id={c.contact_id} /> <span className="text-xs text-gray-500">{ct?.job_title}</span> · <BrandLink id={c.brand_id} /></div>
                  <div className={cx("text-xs", c.overdue ? "text-red-600" : "text-amber-700")}>{c.reason}</div>
                  {c.last && <div className="text-xs text-gray-500 truncate">Last: {c.last.event_type.replace(/_/g, " ")} ({c.last.outcome}) · {ago(c.last.occurred_at, asOf)}</div>}
                </div>
                <Btn size="sm" variant="primary" onClick={() => openModal({ type: "log", prefill: { brand_id: c.brand_id, contact_id: c.contact_id } })}>Log interaction</Btn>
                <Btn size="sm" onClick={() => openModal({ type: "task", prefill: { linked_type: "brand", linked_id: c.brand_id, contact_id: c.contact_id, title: `Contact ${ct?.contact_name}`, due_date: asOf, priority: "High" } })}>Create task</Btn>
              </li>); })}</ul> : <Empty text="Nobody due for contact today." />}
          </Card>
        </div>
        <div className="xl:col-span-2 space-y-4">
          <Card title={`Open deals (${open.length})`} right={<button className="text-indigo-700 text-sm hover:underline" onClick={() => router.push(href(`/pipeline?stage=open&view=table${me}`))}>Open pipeline</button>}>
            <table className="w-full text-sm"><thead className="text-xs text-gray-500"><tr><th className="text-left">Deal</th><th className="text-left">Stage</th><th className="text-right">Value</th><th className="text-right">Days</th><th className="text-right">Next task</th></tr></thead>
              <tbody>{[...open].sort((a, b) => b.days_in_stage - a.days_in_stage).slice(0, 12).map((d) => { const nt = nextTask(d.opportunity_id); return <tr key={d.opportunity_id} className="border-t"><td className="py-1.5"><DealLink id={d.opportunity_id} name={d.brand_name} /></td><td><StageChip stage={d.stage} /></td><td className="text-right tabular whitespace-nowrap">{inrShort(d.proposed)}</td><td className={cx("text-right tabular", d.days_in_stage > (s.kpis.median_days_to_confirm ?? 10) && "text-red-600 font-medium")}>{d.days_in_stage}</td><td className="text-right text-xs">{nt ? fdate(nt.due_date).slice(0, 6) : "—"}</td></tr>; })}</tbody></table>
            {!open.length && <Empty text="No open deals." />}
          </Card>
          <Card title="My attention items" right={<button className="text-indigo-700 text-sm hover:underline" onClick={() => router.push(href(`/attention${myOwner ? `?owner=${myOwner}` : ""}`))}>See all</button>}>
            {attention.length ? <ul className="space-y-2">{attention.map((i) => <li key={i.key} className={cx("border-l-4 pl-2 text-sm", i.severity === "High" ? "border-red-500" : i.severity === "Medium" ? "border-amber-500" : "border-gray-300")}><div className="text-xs text-gray-500">{i.type}</div><div>{i.headline}</div><div className="mt-1"><FixButtons item={i} compact /></div></li>)}</ul> : <Empty text="Nothing needs attention." />}
          </Card>
          <Card title="Recent activity on my brands">
            <ul className="space-y-1.5">{feed.map((e, i) => <li key={i} className="text-sm flex gap-2"><span className={cx("w-2 h-2 rounded-full mt-1.5 shrink-0", e.kind === "confirmed" ? "bg-emerald-500" : e.kind === "lost" ? "bg-red-500" : e.kind === "stage" ? "bg-sky-500" : "bg-gray-300")} /><span className="flex-1">{e.brand_id ? <BrandLink id={e.brand_id} name={e.text} className="text-gray-800" /> : e.text}</span><span className="text-xs text-gray-400 whitespace-nowrap">{ago(e.at, asOf)}</span></li>)}</ul>
            {!feed.length && <Empty text="No recent activity." />}
          </Card>
        </div>
      </div>
      <div className="hidden">{ftime(asOf)}{addDays(asOf, 1)}{daysBetween(asOf, asOf)}</div>
    </div>
  );
}
