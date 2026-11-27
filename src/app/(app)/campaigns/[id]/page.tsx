"use client";
import { use, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/AppContext";
import { Card, PageHeader, Btn, FlagChip, Chip, OwnerLink, BrandLink, ContactLink, StageChip, StatusChip, DataTable, Empty, Select, PriorityChip, cx } from "@/components/ui";
import { Funnel } from "@/components/charts";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import { SERIES } from "@/components/charts";
import { inr, pct, fdate, fdateShort, label } from "@/lib/format";
import { taskBucket, STAGES } from "@/lib/calc";

export default function CampaignDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { snap, db, openModal, askAI, setPageContext, openDrawer, asOf } = useApp();
  const s = snap!;
  const c = s.campaignRows.find((r) => r.sponsor_campaign_id === id);
  const meta = db!.campaigns.find((x) => x.sponsor_campaign_id === id);
  const [stage, setStage] = useState("");
  useEffect(() => { setPageContext(c ? `Campaign ${c.campaign_name} (${id})` : ""); return () => setPageContext(""); }, [c, id, setPageContext]);
  const funnel = useMemo(() => s.funnel({ campaign: id }), [s, id]);
  const weekly = useMemo(() => {
    const m = new Map<string, { week: string; outreach: number; replies: number; confirmations: number }>();
    const wk = (ts: string) => { const d = new Date(ts.slice(0, 10) + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
    const get = (w: string) => { if (!m.has(w)) m.set(w, { week: w, outreach: 0, replies: 0, confirmations: 0 }); return m.get(w)!; };
    for (const i of s.interactions.filter((i) => i.sponsor_campaign_id === id)) { if (i.event_type === "outreach_sent") get(wk(i.occurred_at)).outreach++; if (i.event_type === "replied" || i.event_type === "web_inbound") get(wk(i.occurred_at)).replies++; }
    for (const d of s.deals.filter((d) => d.sponsor_campaign_id === id && d.first_confirmed_at)) get(wk(d.first_confirmed_at!)).confirmations++;
    return [...m.values()].sort((a, b) => (a.week < b.week ? -1 : 1));
  }, [s, id]);
  if (!c || !meta) return <Empty text="Campaign not found." />;
  const brandIds = [...new Set([...s.interactions.filter((i) => i.sponsor_campaign_id === id).map((i) => i.brand_id), ...s.deals.filter((d) => d.sponsor_campaign_id === id).map((d) => d.brand_id)])];
  const rows = brandIds.map((bid) => {
    const b = s.brandRows.find((x) => x.brand_id === bid)!;
    const li = [...s.interactions].reverse().find((i) => i.brand_id === bid && i.sponsor_campaign_id === id);
    const d = s.deals.find((x) => x.brand_id === bid && x.sponsor_campaign_id === id);
    return { ...b, li, d };
  }).filter((r) => r.brand_id && (!stage || r.d?.stage === stage));
  const tasks = db!.tasks.filter((t) => t.linked_type === "campaign" && t.linked_id === id && t.status !== "Done");
  const acts = s.activations.filter((a) => s.deals.some((d) => d.opportunity_id === a.opportunity_id && d.sponsor_campaign_id === id));
  const arrow = (v: number | null, t: number | null) => (v == null || t == null ? "" : v >= t ? "▲" : "▼");
  const users = (uid: string) => db!.users.find((u) => u.user_id === uid)?.name ?? uid;

  return (
    <div>
      <PageHeader crumbs={[{ href: "/campaigns", label: "Campaigns" }]} title={<span className="flex items-center gap-2 flex-wrap">{c.campaign_name} <Chip>{c.channel}</Chip><Chip color={c.status === "Active" ? "green" : c.status === "Paused" ? "amber" : "red"}>{c.status}</Chip><FlagChip flag={c.flag} reason={c.flag_reason} /></span>}
        right={<>
          <Btn onClick={() => openModal({ type: "campaign", sponsor_campaign_id: id })}>Edit campaign</Btn>
          <Btn onClick={() => openModal({ type: "campaign", sponsor_campaign_id: id, tab: "decision" })}>Record decision</Btn>
          <Btn onClick={() => openModal({ type: "task", prefill: { linked_type: "campaign", linked_id: id, title: `${c.campaign_name}: ` } })}>+ Task for this campaign</Btn>
          <Btn variant="primary" onClick={() => askAI(`How is ${c.campaign_name} performing and what should we do?`)}>✦ Ask AI about this campaign</Btn>
        </>} />
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <Card title="About"><dl className="grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-gray-500">Objective</dt><dd>{meta.objective}</dd></div><div><dt className="text-xs text-gray-500">Audience</dt><dd>{meta.audience}</dd></div><div><dt className="text-xs text-gray-500">Owner</dt><dd><OwnerLink id={meta.owner_id} /></dd></div><div><dt className="text-xs text-gray-500">Planned</dt><dd>{fdate(meta.planned_start_at)} – {fdate(meta.planned_end_at)} · created {fdate(meta.created_at)}</dd></div></dl></Card>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[["Brands reached", c.brands_reached, ""], ["Reply rate", pct(c.reply_rate), `${arrow(c.reply_rate, s.teamReplyRate)} team ${pct(s.teamReplyRate)}`], ["Meetings held", c.meetings_held, "distinct brands"], ["Win rate", pct(c.win_rate), `${arrow(c.win_rate, s.teamWinRate)} team ${pct(s.teamWinRate)} · ${c.confirmed}/${c.finished}`], ["Rs won", inr(c.rs_won), `${c.deals_opened} deals opened`]].map(([l, v, sub]) => (
              <div key={String(l)} className="bg-white border rounded-xl p-3"><div className="text-xs text-gray-500">{l}</div><div className="text-lg font-semibold tabular">{v}</div><div className={cx("text-[11px]", String(sub).startsWith("▲") ? "text-emerald-600" : String(sub).startsWith("▼") ? "text-red-600" : "text-gray-500")}>{sub}</div></div>
            ))}
          </div>
          <Card title="Campaign funnel"><Funnel stages={funnel} /></Card>
          <Card title="Weekly trend"><ResponsiveContainer width="100%" height={220}><BarChart data={weekly} margin={{ left: -20, right: 4, top: 8 }}><CartesianGrid stroke="#ebebea" vertical={false} /><XAxis dataKey="week" tickFormatter={fdateShort} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip labelFormatter={(l) => `Week of ${fdate(String(l))}`} contentStyle={{ fontSize: 12 }} /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar dataKey="outreach" name="Outreach sent" fill={SERIES[0]} radius={[4, 4, 0, 0]} /><Bar dataKey="replies" name="Replies / inbound" fill={SERIES[1]} radius={[4, 4, 0, 0]} /><Bar dataKey="confirmations" name="Confirmations" fill={SERIES[2]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></Card>
          <Card title={`Brands and deals (${rows.length})`} right={<Select value={stage} onChange={setStage} placeholder="All stages" options={STAGES.map((x) => ({ value: x, label: label(x) }))} />}>
            <DataTable rows={rows} rowKey={(r) => r.brand_id} csvName={`campaign-${id}`} defaultSort="value" searchText={(r) => r.brand_name}
              cols={[
                { key: "brand", label: "Brand", sort: (r) => r.brand_name, render: (r) => <BrandLink id={r.brand_id} name={r.brand_name} /> },
                { key: "contact", label: "Contact", render: (r) => <ContactLink id={r.li?.contact_id ?? r.d?.primary_contact_id} /> },
                { key: "li", label: "Latest interaction", sort: (r) => r.li?.occurred_at ?? null, render: (r) => (r.li ? <span className="text-xs">{label(r.li.event_type)} · {fdate(r.li.occurred_at)}</span> : "—") },
                { key: "status", label: "Qualification", sort: (r) => r.status, render: (r) => <StatusChip status={r.status} /> },
                { key: "stage", label: "Deal stage", sort: (r) => r.d?.stage ?? null, render: (r) => <StageChip stage={r.d?.stage} /> },
                { key: "value", label: "Value", sort: (r) => (r.d ? (r.d.stage === "partner_confirmed" ? r.d.confirmed : r.d.proposed) : null), render: (r) => (r.d ? inr(r.d.stage === "partner_confirmed" ? r.d.confirmed : r.d.proposed) : "—") },
                { key: "owner", label: "Owner", sort: (r) => r.d?.owner_name ?? r.owner_name, render: (r) => <OwnerLink id={r.d?.owner_id ?? r.owner_id} /> },
              ]} />
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Flag explanation"><div className="text-sm space-y-2"><div><FlagChip flag={c.flag} /> {c.flag_reason}</div><p className="text-gray-600">This campaign reached {c.brands_reached} brands; {pct(c.reply_rate)} replied (team {pct(s.teamReplyRate)}). It opened {c.deals_opened} deals: {c.confirmed} confirmed, {c.lost} lost or withdrawn, {c.open} still open. Win rate {pct(c.win_rate)} vs team {pct(s.teamWinRate)}.</p><p className="text-[11px] text-gray-400">Rules (checked in order): Too early → Stop (review) → Change → Scale. A person decides.</p></div></Card>
          <Card title="Decision history" right={<Btn size="sm" onClick={() => openModal({ type: "campaign", sponsor_campaign_id: id, tab: "decision" })}>Record decision</Btn>}>
            {c.decisions.length ? <ul className="space-y-2">{c.decisions.map((d) => <li key={d.decision_id} className="text-sm border rounded p-2"><div className="flex items-center gap-2"><Chip color={d.decision === "Scale" ? "green" : d.decision === "Stop" ? "red" : d.decision === "Change" ? "amber" : "gray"}>{d.decision}</Chip><span className="text-xs text-gray-500">{users(d.decided_by)} · {fdate(d.decided_at)} · flag then: {d.flag_at_time ?? "—"}</span></div><div className="mt-1">{d.reason}</div></li>)}</ul> : <Empty text="No decisions recorded." action={<Btn size="sm" onClick={() => openModal({ type: "campaign", sponsor_campaign_id: id, tab: "decision" })}>Record decision</Btn>} />}
          </Card>
          <Card title={`Tasks (${tasks.length})`} right={<Btn size="sm" onClick={() => openModal({ type: "task", prefill: { linked_type: "campaign", linked_id: id } })}>+ Task</Btn>}>
            {tasks.length ? <ul className="space-y-1.5">{tasks.map((t) => <li key={t.task_id} className="text-sm flex items-center gap-2"><button className="flex-1 text-left hover:underline" onClick={() => openDrawer({ type: "task", id: t.task_id })}>{t.title}</button><span className="text-xs text-gray-500">{s.teamName(t.owner_id).split(" ")[0]}</span><span className={cx("text-xs", taskBucket(t, asOf) === "Overdue" && "text-red-600")}>{fdate(t.due_date)}</span><PriorityChip p={t.priority} /></li>)}</ul> : <div className="text-sm text-gray-400">No open tasks.</div>}
          </Card>
          <Card title="Activations">{acts.length ? acts.map((a) => <div key={a.activation_id} className="text-sm mb-1"><BrandLink id={a.brand_id} /> → <Chip color="violet">{a.attendee_campaign_name}</Chip><div className="text-[11px] text-gray-500">Association only, not proof of extra attendance.</div></div>) : <div className="text-sm text-gray-400">None linked through this campaign&apos;s deals.</div>}</Card>
        </div>
      </div>
    </div>
  );
}
