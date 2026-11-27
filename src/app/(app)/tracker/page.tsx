"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { Card, Metric, PageHeader, Btn, Progress, DataTable, BrandLink, CampaignLink, OwnerLink, Chip, Select, cx } from "@/components/ui";
import { HBars } from "@/components/charts";
import { activityFeed } from "@/lib/calc";
import { inr, inrShort, fdate, ftime, label, pct } from "@/lib/format";

function useFlash(v: number) {
  const prev = useRef(v); const [f, setF] = useState<"up" | "down" | null>(null);
  useEffect(() => { if (v !== prev.current) { setF(v > prev.current ? "up" : "down"); prev.current = v; const t = setTimeout(() => setF(null), 1000); return () => clearTimeout(t); } }, [v]);
  return f;
}

export default function Tracker() {
  const { snap, db, href, asOf } = useApp();
  const router = useRouter();
  const s = snap!; const k = s.kpis;
  const [ind, setInd] = useState(""); const [camp, setCamp] = useState(""); const [own, setOwn] = useState("");
  const loadedIds = useRef<Set<string> | null>(null);
  if (!loadedIds.current) loadedIds.current = new Set(s.confirmed.map((d) => d.opportunity_id));
  const f1 = useFlash(k.confirmed_partnerships), f2 = useFlash(k.confirmed_value_inr), f3 = useFlash(k.negotiating);

  const order = useMemo(() => [...s.confirmed].sort((a, b) => (a.first_confirmed_at! < b.first_confirmed_at! ? -1 : 1)).map((d) => d.opportunity_id), [s]);
  const confirmedAt = (d: (typeof s.confirmed)[number]) => { const h = [...d.history].reverse(); let at = d.last_change; for (const x of h) { if (x.stage !== "partner_confirmed") break; at = x.effective_at; } return at; };
  const rows = s.confirmed.filter((d) => (!ind || d.industry === ind) && (!camp || d.sponsor_campaign_id === camp) && (!own || d.owner_id === own))
    .map((d) => ({ ...d, n: order.indexOf(d.opportunity_id) + 1, confirmed_at: confirmedAt(d), activation: s.activations.find((a) => a.opportunity_id === d.opportunity_id), isNew: !loadedIds.current!.has(d.opportunity_id) }));
  const byInd = useMemo(() => s.industryRows.map((r) => ({ name: r.industry, value: r.rs_won, count: r.confirmed })).filter((r) => r.count || r.value).sort((a, b) => b.value - a.value), [s]);
  const byCamp = s.campaignRows.map((c) => ({ name: c.campaign_name, id: c.sponsor_campaign_id, value: c.rs_won, count: c.confirmed })).sort((a, b) => b.value - a.value);
  const feed = activityFeed(s, { limit: 20 });
  const lost = s.deals.filter((d) => ["lost", "withdrawn"].includes(d.stage) || d.reverted).sort((a, b) => (a.last_change < b.last_change ? 1 : -1));
  const lostFrom = (d: (typeof s.deals)[number]) => { const h = d.history; for (let i = h.length - 1; i > 0; i--) if (h[i].stage !== h[i - 1].stage) return h[i - 1].stage; return "—"; };
  const feedColor: Record<string, string> = { confirmed: "text-emerald-600", stage: "text-sky-600", lost: "text-red-600", interaction: "text-gray-400", task: "text-gray-400", edit: "text-gray-400" };
  const feedIcon: Record<string, string> = { confirmed: "●", stage: "▲", lost: "✕", interaction: "•", task: "☑", edit: "✎" };

  return (
    <div>
      <PageHeader title="Live Sponsor Tracker" sub={`Who has agreed, as of ${fdate(asOf)}`} right={<><span className="flex items-center gap-1.5 text-sm text-emerald-700"><span className="w-2 h-2 rounded-full bg-emerald-500 live-dot" />Live · Updates instantly</span><Btn onClick={() => router.push(href("/pipeline"))}>Open pipeline</Btn></>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Metric label="Sponsors confirmed" value={k.confirmed_partnerships} flash={f1} formula="Deals whose latest stage is partner_confirmed" onClick={() => router.push(href("/pipeline?stage=partner_confirmed&view=table"))}>
          <div className="mt-2"><Progress value={k.partnerships_progress ?? 0} color={k.partnership_gap ? "bg-amber-500" : "bg-emerald-500"} /></div>
          <div className="text-xs text-gray-500 mt-1">Goal {k.partnerships_goal} ({pct(k.partnerships_progress)}) · {k.partnership_gap ? `${k.partnership_gap} to go` : "goal reached"}</div>
        </Metric>
        <Metric label="Confirmed funding" value={inrShort(k.confirmed_value_inr)} flash={f2} sub={<span title="The dataset records reported partnership values, not payments">Confirmed value, not cash received ⓘ</span>} formula="Sum of confirmed_value_inr on confirmed deals" />
        <Metric label="In negotiation" value={<>{k.negotiating} <span className="text-base font-normal text-gray-500">· {inrShort(k.negotiating_value_inr)}</span></>} flash={f3} sub={<button className="text-indigo-700 hover:underline" onClick={() => router.push(href("/pipeline?stage=negotiating&view=table"))}>View deals</button>} formula="Deals whose latest stage is negotiating; value = proposed" />
        <Metric label="Days to fest" value={k.days_to_fest > 0 ? k.days_to_fest : "Fest started"} sub={`Last confirmation: ${fdate(k.last_confirmation_at)}`} formula="12 Apr 2025 minus as-of date" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-4">
        <div className="xl:col-span-2">
          <Card title={`Confirmed sponsors (${rows.length})`} right={<>
            <Select value={ind} onChange={setInd} placeholder="All industries" options={[...new Set(s.confirmed.map((d) => d.industry))].sort().map((x) => ({ value: x, label: x }))} />
            <Select value={camp} onChange={setCamp} placeholder="All campaigns" options={db!.campaigns.map((c) => ({ value: c.sponsor_campaign_id, label: c.campaign_name }))} />
            <Select value={own} onChange={setOwn} placeholder="All owners" options={db!.team.map((t) => ({ value: t.owner_id, label: t.owner_name }))} />
          </>}>
            <DataTable rows={rows} rowKey={(r) => r.opportunity_id} onRowClick={(r) => router.push(href(`/deals/${r.opportunity_id}`))} defaultSort="date" csvName="confirmed-sponsors" searchText={(r) => r.brand_name}
              cols={[
                { key: "n", label: "#", sort: (r) => r.n },
                { key: "brand", label: "Brand", sort: (r) => r.brand_name, render: (r) => <span className="flex items-center gap-1"><BrandLink id={r.brand_id} name={r.brand_name} />{r.isNew && <Chip color="green">NEW</Chip>}</span> },
                { key: "industry", label: "Industry", sort: (r) => r.industry },
                { key: "value", label: "Confirmed value", sort: (r) => r.confirmed, render: (r) => <span className="tabular">{inr(r.confirmed)}</span> },
                { key: "date", label: "Date confirmed", sort: (r) => r.confirmed_at, render: (r) => fdate(r.confirmed_at) },
                { key: "camp", label: "Source campaign", sort: (r) => r.campaign_name, render: (r) => <CampaignLink id={r.sponsor_campaign_id} /> },
                { key: "owner", label: "Deal owner", sort: (r) => r.owner_name, render: (r) => <OwnerLink id={r.owner_id} /> },
                { key: "act", label: "Activation", csv: (r) => r.activation?.attendee_campaign_name ?? "", render: (r) => (r.activation ? <Chip color="violet" title="Association only, not proof of extra attendance">{r.activation.attendee_campaign_name}</Chip> : null) },
              ]} />
            <div className="text-sm font-medium mt-2 tabular">Total: {rows.length} sponsors · {inr(rows.reduce((a, r) => a + r.confirmed, 0))}</div>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Live activity feed">
            <ul className="space-y-1.5 max-h-80 overflow-y-auto">{feed.map((e, i) => <li key={`${e.at}${i}`} className="text-sm flex gap-2 slide-in"><span className={cx("w-4", feedColor[e.kind])}>{feedIcon[e.kind]}</span><span className="flex-1">{e.brand_id ? <BrandLink id={e.brand_id} name={e.text} className="text-gray-800" /> : e.text}<span className="block text-[11px] text-gray-400">{e.owner_id ? s.teamName(e.owner_id) + " · " : ""}{ftime(e.at)}</span></span></li>)}</ul>
          </Card>
          <Card title="Funding by industry"><HBars data={byInd} labelKey="name" valueKey="value" countKey="count" active={ind || null} onClick={(n) => setInd(ind === n ? "" : n)} /></Card>
          <Card title="Funding by campaign"><HBars data={byCamp} labelKey="name" valueKey="value" countKey="count" active={db!.campaigns.find((c) => c.sponsor_campaign_id === camp)?.campaign_name ?? null} onClick={(n) => { const id = byCamp.find((c) => c.name === n)?.id ?? ""; setCamp(camp === id ? "" : id); }} /></Card>
        </div>
      </div>
      <Card title="Recently lost or withdrawn">
        <DataTable rows={lost} rowKey={(r) => r.opportunity_id} onRowClick={(r) => router.push(href(`/deals/${r.opportunity_id}`))} defaultSort="date" pageSize={10} csvName="lost-deals"
          cols={[
            { key: "brand", label: "Brand", sort: (r) => r.brand_name, render: (r) => <span className="flex gap-1 items-center"><BrandLink id={r.brand_id} name={r.brand_name} />{r.reverted && <Chip color="amber" title="Was confirmed earlier, later changed stage">Reverted</Chip>}</span> },
            { key: "value", label: "Value", sort: (r) => r.proposed, render: (r) => inr(r.proposed) },
            { key: "stage", label: "Now", sort: (r) => r.stage, render: (r) => label(r.stage) },
            { key: "from", label: "Lost from stage", sort: (r) => lostFrom(r), render: (r) => label(lostFrom(r)) },
            { key: "date", label: "Date", sort: (r) => r.last_change, render: (r) => fdate(r.last_change) },
            { key: "owner", label: "Owner", sort: (r) => r.owner_name, render: (r) => <OwnerLink id={r.owner_id} /> },
          ]} />
      </Card>
    </div>
  );
}
