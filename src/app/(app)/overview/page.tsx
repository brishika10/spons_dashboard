"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { Card, Metric, PageHeader, Btn, Select, goalTone, Chip, Tabs } from "@/components/ui";
import LiveSponsors, { useFlash } from "@/components/LiveSponsors";
import { Funnel, TrendCharts, ReplyMix, WeeklyBars, Ring } from "@/components/charts";
import { trend, activityStats } from "@/lib/calc";
import { inr, inrShort, pct, fdate, label } from "@/lib/format";

export default function Overview() {
  const { snap, db, asOf, href, askAI } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const [tab, setTab] = useState<"performance" | "sponsors">(params.get("tab") === "sponsors" ? "sponsors" : "performance");
  const [camp, setCamp] = useState("");
  const [owner, setOwner] = useState("");
  const s = snap!; const k = s.kpis;
  const fConf = useFlash(k.confirmed_partnerships), fVal = useFlash(k.confirmed_value_inr), fOpen = useFlash(k.open_deals);
  const funnel = useMemo(() => s.funnel({ campaign: camp || undefined, owner: owner || undefined }), [s, camp, owner]);
  const tr = useMemo(() => trend(db!, asOf), [db, asOf]);
  const act = useMemo(() => activityStats(s), [s]);
  const launch = db!.targets[0];
  const reqHigher = k.required_pace_per_week == null ? k.partnership_gap > 0 : k.required_pace_per_week > k.current_pace_per_week;
  const go = (p: string) => router.push(href(p));
  const funnelTarget: Record<string, string> = { researched: "", contacted: "", replied: "", meeting: "", qualified: "?status=qualified", deal: "?has_deal=1", proposal: "?has_deal=1", confirmed: "?deal_stage=partner_confirmed" };

  return (
    <div>
      <PageHeader title="Overview" sub={`Team performance vs target as of ${fdate(asOf)}`} right={<>
        <span title={`Earlier: ${launch.target_version} — ${launch.qualified_brands_goal} qualified / ${launch.confirmed_partnerships_goal} partnerships from ${fdate(launch.effective_at)}`}><Chip color="indigo">{k.target_version}, from {fdate(k.target_effective_at)}</Chip></span>
        <Btn onClick={() => window.print()}>Export summary (PDF)</Btn>
        <Btn onClick={() => askAI("Are we on track for partnerships?")}>Ask AI</Btn>
      </>} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        <Metric label="Qualified brands" value={k.qualified_brands} sub={<>Goal {k.qualified_goal} ({pct(k.qualified_progress)})</>} tone={goalTone(k.qualified_progress)} formula="Count of brands whose latest qualification status (≤ as-of) is 'qualified'" onClick={() => go("/brands?status=qualified")} />
        <Metric label="Confirmed partnerships" flash={fConf} value={k.confirmed_partnerships} sub={<>Goal {k.partnerships_goal} ({pct(k.partnerships_progress)}) · gap {k.partnership_gap}</>} tone={goalTone(k.partnerships_progress)} formula="Count of deals whose latest stage (≤ as-of) is partner_confirmed" onClick={() => go("/pipeline?stage=partner_confirmed&view=table")} />
        <Metric label="Confirmed value" flash={fVal} value={inrShort(k.confirmed_value_inr)} sub={<>Avg deal {inr(k.avg_deal_inr)} · not cash received</>} formula="Sum of confirmed_value_inr on confirmed deals. Avg = value / confirmed deals. Reported value, not bank receipt." onClick={() => go("/pipeline?stage=partner_confirmed&view=table")} />
        <Metric label="Open pipeline" flash={fOpen} value={<>{k.open_deals} <span className="text-base font-normal text-gray-500">· {inrShort(k.open_value_inr)}</span></>} sub={<span title={k.open_by_stage.map((x) => `${label(x.stage)}: ${x.count} (${inr(x.value)})`).join("\n")}>{k.open_by_stage.map((x) => `${label(x.stage).split(" ")[0]} ${x.count}`).join(" · ")}</span>} formula="Deals whose latest stage is prospecting, contacted, proposal_sent or negotiating; value = sum of proposed value" onClick={() => go("/pipeline?stage=open")} />
        <Metric label="Projected confirmations" value={k.projected_confirmations} sub={<>vs goal {k.partnerships_goal}{k.projection_low_data ? " · low data" : ""}</>} tone={goalTone(k.projected_confirmations / k.partnerships_goal)} formula="Confirmed + Σ over open deals of the source campaign's confirmation rate (confirmed / finished). Campaigns with <5 finished deals use confirmed / deals opened ('low data')." onClick={() => go("/pipeline?stage=open&view=table")} />
        <Metric label="Win rate" value={pct(k.win_rate)} sub={<>{k.confirmed_partnerships} of {k.finished_deals} finished deals · {k.lost} lost · {k.withdrawn} withdrawn</>} formula="Confirmed / (confirmed + lost + withdrawn)" onClick={() => go("/pipeline?stage=finished&view=table")} />
        <Metric label="Cash received" value="Not in data" tone="muted" formula="The dataset has confirmed (reported) values but no payment records." sub="Confirmed value ≠ cash" />
        <Metric label="Sponsorship spend" value="Not in data" tone="muted" formula="No spend, budget or hours are recorded in the dataset." sub="Effort measured as brands reached" />
        <Metric label="Days to fest" value={k.days_to_fest > 0 ? k.days_to_fest : "Fest started"} tone="neutral" sub={`Fest 12–13 Apr 2025 · last confirmation ${fdate(k.last_confirmation_at)}`} />
      </div>

      <div className="flex items-center justify-between gap-3">
        <Tabs tabs={[{ key: "performance", label: "Performance" }, { key: "sponsors", label: `Live sponsors (${k.confirmed_partnerships})` }]} value={tab} onChange={setTab} />
        {tab === "sponsors" && <span className="flex items-center gap-1.5 text-xs text-emerald-700 mb-3"><span className="w-2 h-2 rounded-full bg-emerald-500 live-dot" />Updates live</span>}
      </div>
      {tab === "sponsors" ? <LiveSponsors /> : <>
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-4">
        <Card className="lg:col-span-3" title="Funnel (distinct brands)" right={<>
          <Select value={camp} onChange={setCamp} placeholder="All campaigns" options={db!.campaigns.map((c) => ({ value: c.sponsor_campaign_id, label: c.campaign_name }))} />
          <Select value={owner} onChange={setOwner} placeholder="All owners" options={db!.team.map((t) => ({ value: t.owner_id, label: t.owner_name }))} />
        </>}>
          <Funnel stages={funnel} onClick={(key) => go(`/brands${funnelTarget[key] ?? ""}${owner ? (funnelTarget[key] ? "&" : "?") + "owner=" + owner : ""}`)} />
          <p className="text-[11px] text-gray-400 mt-2">Each bar counts distinct brands; conversion = stage / previous stage. Campaign filter uses interactions in that campaign and deals originating from it.</p>
        </Card>
        <Card className="lg:col-span-2" title="Target tracker">
          <div className="flex justify-around py-2">
            <Ring value={k.qualified_progress} label="Qualified brands" sub={`${k.qualified_brands} of ${k.qualified_goal}`} />
            <Ring value={k.partnerships_progress} label="Confirmed partnerships" sub={`${k.confirmed_partnerships} of ${k.partnerships_goal}`} />
          </div>
          <div className={`mt-3 rounded-lg p-3 text-sm ${reqHigher ? "bg-red-50 text-red-800 border border-red-200" : "bg-emerald-50 text-emerald-800 border border-emerald-200"}`}>
            {k.partnership_gap === 0 ? <>Partnership goal reached.</> : <>Gap: <b>{k.partnership_gap}</b> partnerships. Required pace: <b>{k.required_pace_per_week == null ? "n/a — fest has started" : `${k.required_pace_per_week.toFixed(1)} per week`}</b>. Current pace (last 14 days): <b>{k.current_pace_per_week.toFixed(1)} per week</b> ({k.confirmations_last_14_days} confirmations).</>}
            <div className="text-[11px] mt-1 opacity-80">Required = gap / (days to 12 Apr ÷ 7). Current = confirmations in last 14 days ÷ 2.</div>
          </div>
        </Card>
      </div>

      <Card title="Trend" className="mb-4"><TrendCharts data={tr} asOf={asOf} festStart={k.fest_start} /><p className="text-[11px] text-gray-400 mt-1">Goal steps from 20 to 28 on 15 Mar (revised plan). Values replay history day by day, so a deal confirmed and later withdrawn drops out on the day it changed.</p></Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Reply quality"><ReplyMix outcomes={act.outcomes} optOuts={act.optOuts} /><p className="text-[11px] text-gray-400 mt-2">Counts reply events (not distinct brands). A positive reply is not qualification.</p></Card>
        <Card title="Weekly activity"><WeeklyBars data={act.weekly} /></Card>
      </div>
      </>}
    </div>
  );
}
