"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { PageHeader, Btn, DataTable, BrandLink, CampaignLink, OwnerLink, StageChip, Select, Chip, cx } from "@/components/ui";
import { STAGES, OPEN_STAGES, type Deal } from "@/lib/calc";
import { inr, inrShort, fdate } from "@/lib/format";

const STAGE_NAME: Record<string, string> = { prospecting: "Prospecting", contacted: "Contacted", proposal_sent: "Proposal sent", negotiating: "Negotiating", partner_confirmed: "Confirmed", lost: "Lost", withdrawn: "Withdrawn" };
const STAGE_DOT: Record<string, string> = { prospecting: "bg-gray-400", contacted: "bg-sky-500", proposal_sent: "bg-violet-500", negotiating: "bg-amber-500", partner_confirmed: "bg-emerald-500", lost: "bg-red-400", withdrawn: "bg-red-300" };

export default function Pipeline() {
  const { snap, db, href, openModal, canEditDeal, user } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const s = snap!;
  const [stage, setStage] = useState(params.get("stage") ?? "");
  const [owner, setOwner] = useState(params.get("owner") === "me" ? user!.owner_id ?? "" : params.get("owner") ?? "");
  const [camp, setCamp] = useState(params.get("campaign") ?? "");
  const [ind, setInd] = useState(params.get("industry") ?? "");
  const [support, setSupport] = useState("");
  const [stalled, setStalled] = useState(params.get("stalled") === "1");

  const nextTask = (id: string) => db!.tasks.filter((t) => t.linked_type === "deal" && t.linked_id === id && t.status !== "Done" && t.due_date).sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1))[0];
  const base = useMemo(() => s.deals.filter((d) => (!owner || d.owner_id === owner) && (!camp || d.sponsor_campaign_id === camp) && (!ind || d.industry === ind) && (!support || d.support_type === support) && (!stalled || d.stalled)), [s, owner, camp, ind, support, stalled]);
  const rows = base.filter((d) => !stage || (stage === "open" ? OPEN_STAGES.includes(d.stage) : stage === "finished" ? !OPEN_STAGES.includes(d.stage) : d.stage === stage));
  const valueOf = (d: Deal) => (d.stage === "partner_confirmed" ? d.confirmed : d.proposed);
  const byStage = (st: string) => base.filter((d) => d.stage === st);
  const filtersOn = !!(owner || camp || ind || support || stalled || stage);
  const ageClass = (d: Deal) => (!OPEN_STAGES.includes(d.stage) ? "bg-gray-100 text-gray-500" : d.days_in_stage > 30 ? "bg-red-50 text-red-700" : d.days_in_stage > s.settings.stall_days ? "bg-amber-50 text-amber-800" : "bg-gray-100 text-gray-600");

  return (
    <div>
      <PageHeader title="Pipeline" sub={`${s.deals.length} deals · ${s.open.length} open worth ${inr(s.open.reduce((a, d) => a + d.proposed, 0))}`} right={<Btn variant="primary" onClick={() => openModal({ type: "deal" })}>+ New deal</Btn>} />

      {/* Stage strip: click a stage to filter the table, click again to show all */}
      <div className="bg-white border border-gray-200 rounded-xl p-2 mb-4 flex items-stretch gap-1 overflow-x-auto">
        {STAGES.map((st, i) => {
          const list = byStage(st);
          const active = stage === st;
          return (
            <div key={st} className="flex items-stretch">
              {i === 4 && <div className="w-px bg-gray-200 mx-2" />}
              <button onClick={() => setStage(active ? "" : st)} title={active ? "Show all stages" : `Show only ${STAGE_NAME[st]}`}
                className={cx("text-left rounded-lg px-3 py-2 min-w-[112px] transition border", active ? "border-indigo-400 bg-indigo-50" : "border-transparent hover:bg-gray-50")}>
                <div className="flex items-center gap-1.5 text-xs text-gray-500"><span className={cx("w-1.5 h-1.5 rounded-full", STAGE_DOT[st])} />{STAGE_NAME[st]}</div>
                <div className="text-lg font-semibold tabular leading-tight mt-0.5">{list.length}</div>
                <div className="text-[11px] text-gray-500 tabular">{inrShort(list.reduce((a, d) => a + valueOf(d), 0))}</div>
              </button>
              {i < 3 && <ArrowRight size={14} className="text-gray-300 self-center mx-0.5" />}
            </div>
          );
        })}
      </div>

      <DataTable rows={rows} rowKey={(r) => r.opportunity_id} defaultSort="days" csvName="pipeline" searchText={(r) => `${r.brand_name} ${r.opportunity_name} ${r.owner_name}`} onRowClick={(r) => router.push(href(`/deals/${r.opportunity_id}`))}
        filters={<>
          <Select value={stage} onChange={setStage} placeholder="All stages" options={[{ value: "open", label: "Open (all)" }, { value: "finished", label: "Closed (all)" }, ...STAGES.map((x) => ({ value: x, label: STAGE_NAME[x] }))]} />
          <Select value={owner} onChange={setOwner} placeholder="All owners" options={db!.team.map((t) => ({ value: t.owner_id, label: t.owner_name }))} />
          <Select value={camp} onChange={setCamp} placeholder="All campaigns" options={db!.campaigns.map((c) => ({ value: c.sponsor_campaign_id, label: c.campaign_name }))} />
          <Select value={ind} onChange={setInd} placeholder="All industries" options={[...new Set(db!.brands.map((b) => b.industry))].sort().map((x) => ({ value: x, label: x }))} />
          <Select value={support} onChange={setSupport} placeholder="Cash and in kind" options={[{ value: "cash", label: "Cash only" }, { value: "in_kind", label: "In kind only" }]} />
          <label className="flex items-center gap-1.5 text-sm text-gray-700"><input type="checkbox" checked={stalled} onChange={(e) => setStalled(e.target.checked)} />Stalled only</label>
          {filtersOn && <Btn size="sm" variant="ghost" onClick={() => { setStage(""); setOwner(""); setCamp(""); setInd(""); setSupport(""); setStalled(false); }}>Clear filters</Btn>}
        </>}
        cols={[
          { key: "brand", label: "Brand", sort: (r) => r.brand_name, render: (r) => <BrandLink id={r.brand_id} name={r.brand_name} /> },
          { key: "stage", label: "Stage", sort: (r) => r.stage, render: (r) => (canEditDeal(r.owner_id) ? <select onClick={(e) => e.stopPropagation()} value={r.stage} onChange={(e) => openModal({ type: "move", opportunity_id: r.opportunity_id, to: e.target.value })} className="border border-gray-200 rounded px-1 py-0.5 text-xs bg-white" title="Change stage">{STAGES.map((x) => <option key={x} value={x}>{STAGE_NAME[x]}</option>)}</select> : <span title={`Owned by ${r.owner_name}; only they or the lead can change it`}><StageChip stage={r.stage} /></span>) },
          { key: "proposed", label: "Proposed", sort: (r) => r.proposed, render: (r) => <span className="tabular whitespace-nowrap">{inr(r.proposed)}</span> },
          { key: "confirmed", label: "Confirmed", sort: (r) => r.confirmed, render: (r) => <span className="tabular whitespace-nowrap">{r.confirmed ? inr(r.confirmed) : "—"}</span> },
          { key: "owner", label: "Owner", sort: (r) => r.owner_name, render: (r) => <span className="whitespace-nowrap"><OwnerLink id={r.owner_id} /></span> },
          { key: "camp", label: "Source campaign", sort: (r) => r.campaign_name, render: (r) => <CampaignLink id={r.sponsor_campaign_id} /> },
          { key: "industry", label: "Industry", sort: (r) => r.industry },
          { key: "type", label: "Type", sort: (r) => r.support_type, render: (r) => (r.support_type === "in_kind" ? <Chip color="violet">In kind</Chip> : "Cash") },
          { key: "last", label: "Last stage change", sort: (r) => r.last_change, render: (r) => <span className="flex items-center gap-1 whitespace-nowrap">{fdate(r.last_change)}{r.reverted && <Chip color="amber" title="Was confirmed earlier, later changed stage">Reverted</Chip>}</span> },
          { key: "days", label: "Days in stage", sort: (r) => r.days_in_stage, render: (r) => <span className={cx("text-xs px-1.5 py-0.5 rounded tabular", ageClass(r))}>{r.days_in_stage}</span> },
          { key: "task", label: "Next task", sort: (r) => nextTask(r.opportunity_id)?.due_date ?? null, render: (r) => fdate(nextTask(r.opportunity_id)?.due_date) },
        ]} />
      <p className="text-xs text-gray-500 mt-2">Change a deal&apos;s stage from the dropdown in its row. Days-in-stage badge: grey up to {s.settings.stall_days} days, amber stalled, red over 30 days.</p>
    </div>
  );
}
