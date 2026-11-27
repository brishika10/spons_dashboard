"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { PageHeader, Btn, DataTable, BrandLink, CampaignLink, OwnerLink, StageChip, Select, Avatar, Chip, cx } from "@/components/ui";
import { STAGES, OPEN_STAGES, type Deal } from "@/lib/calc";
import { inr, inrShort, fdate, label } from "@/lib/format";

export default function Pipeline() {
  const { snap, db, href, openModal, canEditDeal, act, user } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const s = snap!;
  const [view, setView] = useState<"board" | "table">((params.get("view") as "board" | "table") ?? (params.get("stage") ? "table" : "board"));
  const [owner, setOwner] = useState(params.get("owner") === "me" ? user!.owner_id ?? "" : params.get("owner") ?? "");
  const [camp, setCamp] = useState(params.get("campaign") ?? "");
  const [ind, setInd] = useState(params.get("industry") ?? "");
  const [support, setSupport] = useState("");
  const [stage, setStage] = useState(params.get("stage") ?? "");
  const [minV, setMinV] = useState(""); const [maxV, setMaxV] = useState("");
  const [stalled, setStalled] = useState(params.get("stalled") === "1");
  const [drag, setDrag] = useState<string | null>(null);

  const nextTask = (id: string) => db!.tasks.filter((t) => t.linked_type === "deal" && t.linked_id === id && t.status !== "Done" && t.due_date).sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1))[0];
  const deals = useMemo(() => s.deals.filter((d) =>
    (!owner || d.owner_id === owner) && (!camp || d.sponsor_campaign_id === camp) && (!ind || d.industry === ind) && (!support || d.support_type === support) &&
    (!stage || (stage === "open" ? OPEN_STAGES.includes(d.stage) : stage === "finished" ? !OPEN_STAGES.includes(d.stage) : d.stage === stage)) &&
    (!minV || d.proposed >= Number(minV)) && (!maxV || d.proposed <= Number(maxV)) && (!stalled || d.stalled)), [s, owner, camp, ind, support, stage, minV, maxV, stalled]);
  const openVal = s.open.reduce((a, d) => a + d.proposed, 0);
  const valueOf = (d: Deal) => (d.stage === "partner_confirmed" ? d.confirmed : d.proposed);

  const onDrop = (to: string) => {
    if (!drag) return;
    const d = s.deals.find((x) => x.opportunity_id === drag);
    setDrag(null);
    if (!d || d.stage === to) return;
    if (!canEditDeal(d.owner_id)) return;
    openModal({ type: "move", opportunity_id: d.opportunity_id, to });
  };

  const filters = (
    <div className="flex flex-wrap items-center gap-2 mb-3">
      <Select value={owner} onChange={setOwner} placeholder="All owners" options={db!.team.map((t) => ({ value: t.owner_id, label: t.owner_name }))} />
      <Select value={camp} onChange={setCamp} placeholder="All campaigns" options={db!.campaigns.map((c) => ({ value: c.sponsor_campaign_id, label: c.campaign_name }))} />
      <Select value={ind} onChange={setInd} placeholder="All industries" options={[...new Set(db!.brands.map((b) => b.industry))].sort().map((x) => ({ value: x, label: x }))} />
      <Select value={support} onChange={setSupport} placeholder="Cash + in kind" options={[{ value: "cash", label: "Cash" }, { value: "in_kind", label: "In kind" }]} />
      {view === "table" && <Select value={stage} onChange={setStage} placeholder="All stages" options={[{ value: "open", label: "Open (all)" }, { value: "finished", label: "Finished (all)" }, ...STAGES.map((x) => ({ value: x, label: label(x) }))]} />}
      <input value={minV} onChange={(e) => setMinV(e.target.value)} placeholder="Min Rs" type="number" className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm w-24" />
      <input value={maxV} onChange={(e) => setMaxV(e.target.value)} placeholder="Max Rs" type="number" className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm w-24" />
      <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={stalled} onChange={(e) => setStalled(e.target.checked)} />Stalled only (&gt; {s.settings.stall_days} days in stage)</label>
      {(owner || camp || ind || support || stage || minV || maxV || stalled) && <Btn size="sm" variant="ghost" onClick={() => { setOwner(""); setCamp(""); setInd(""); setSupport(""); setStage(""); setMinV(""); setMaxV(""); setStalled(false); }}>Clear</Btn>}
    </div>
  );

  return (
    <div>
      <PageHeader title="Pipeline" sub={`${s.deals.length} deals, ${inr(openVal)} open`} right={<>
        <div className="flex rounded-lg border border-gray-300 overflow-hidden">{(["board", "table"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={cx("px-3 py-1.5 text-sm capitalize", view === v ? "bg-indigo-600 text-white" : "bg-white")}>{v}</button>)}</div>
        <Btn variant="primary" onClick={() => openModal({ type: "deal" })}>+ New deal</Btn>
      </>} />
      {filters}
      {view === "board" ? (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {STAGES.map((st) => {
            const col = deals.filter((d) => d.stage === st);
            return (
              <div key={st} onDragOver={(e) => e.preventDefault()} onDrop={() => onDrop(st)} className={cx("w-60 shrink-0 rounded-xl p-2 border", drag ? "border-dashed border-indigo-300 bg-indigo-50/40" : "border-gray-200 bg-gray-100/70")}>
                <div className="flex items-center justify-between px-1 mb-2"><span className="text-sm font-semibold">{st === "partner_confirmed" ? "Partner confirmed" : label(st)}</span><span className="text-xs text-gray-500 tabular">{col.length} · {inrShort(col.reduce((a, d) => a + valueOf(d), 0))}</span></div>
                <div className="space-y-2 min-h-16">
                  {col.sort((a, b) => b.days_in_stage - a.days_in_stage).map((d) => {
                    const editable = canEditDeal(d.owner_id); const nt = nextTask(d.opportunity_id);
                    return (
                      <div key={d.opportunity_id} draggable={editable} onDragStart={() => setDrag(d.opportunity_id)} onDragEnd={() => setDrag(null)} onClick={() => router.push(href(`/deals/${d.opportunity_id}`))}
                        className={cx("bg-white rounded-lg border border-gray-200 p-2.5 shadow-sm text-sm hover:shadow-md", editable ? "cursor-grab" : "cursor-pointer")} title={editable ? "Drag to change stage" : `Owned by ${d.owner_name} — only they or the lead can move it`}>
                        <div className="flex items-start justify-between gap-1"><span className="font-semibold leading-tight">{d.brand_name}</span>{!editable && <span className="text-gray-400 text-xs">🔒</span>}</div>
                        <div className="flex items-center justify-between mt-1"><span className="tabular font-medium">{inr(valueOf(d))}</span><span title={d.owner_name}><Avatar name={d.owner_name} /></span></div>
                        <div className="flex flex-wrap items-center gap-1 mt-1.5"><Chip color="indigo">{d.campaign_name}</Chip>{d.support_type === "in_kind" && <Chip color="violet">in kind</Chip>}{d.reverted && <Chip color="amber">Reverted</Chip>}</div>
                        <div className="flex justify-between text-[11px] mt-1.5 text-gray-500"><span className={cx(d.stalled && "text-red-600 font-medium")}>{d.days_in_stage}d in stage</span>{nt && <span>Task {fdate(nt.due_date).slice(0, 6)}</span>}</div>
                      </div>
                    );
                  })}
                  {!col.length && <div className="text-xs text-gray-400 text-center py-4">No deals</div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <DataTable rows={deals} rowKey={(r) => r.opportunity_id} defaultSort="days" csvName="pipeline" searchText={(r) => `${r.brand_name} ${r.opportunity_name} ${r.owner_name}`} onRowClick={(r) => router.push(href(`/deals/${r.opportunity_id}`))}
          cols={[
            { key: "deal", label: "Deal", sort: (r) => r.opportunity_id, render: (r) => <span className="text-xs text-gray-500">{r.opportunity_id}</span> },
            { key: "brand", label: "Brand", sort: (r) => r.brand_name, render: (r) => <BrandLink id={r.brand_id} name={r.brand_name} /> },
            { key: "stage", label: "Stage", sort: (r) => r.stage, render: (r) => <InlineStage d={r} /> },
            { key: "proposed", label: "Proposed", sort: (r) => r.proposed, render: (r) => <span className="tabular">{inr(r.proposed)}</span> },
            { key: "confirmed", label: "Confirmed", sort: (r) => r.confirmed, render: (r) => <span className="tabular">{r.confirmed ? inr(r.confirmed) : "—"}</span> },
            { key: "owner", label: "Owner", sort: (r) => r.owner_name, render: (r) => <OwnerLink id={r.owner_id} /> },
            { key: "camp", label: "Source campaign", sort: (r) => r.campaign_name, render: (r) => <CampaignLink id={r.sponsor_campaign_id} /> },
            { key: "industry", label: "Industry", sort: (r) => r.industry },
            { key: "created", label: "Created", sort: (r) => r.created_at, render: (r) => fdate(r.created_at) },
            { key: "last", label: "Last stage change", sort: (r) => r.last_change, render: (r) => fdate(r.last_change) },
            { key: "days", label: "Days in stage", sort: (r) => r.days_in_stage, render: (r) => <span className={cx("tabular", r.stalled && "text-red-600 font-medium")}>{r.days_in_stage}</span> },
            { key: "task", label: "Next task", sort: (r) => nextTask(r.opportunity_id)?.due_date ?? null, render: (r) => fdate(nextTask(r.opportunity_id)?.due_date) },
          ]} />
      )}
    </div>
  );

  function InlineStage({ d }: { d: Deal }) {
    if (!canEditDeal(d.owner_id)) return <StageChip stage={d.stage} />;
    return <select onClick={(e) => e.stopPropagation()} value={d.stage} onChange={(e) => openModal({ type: "move", opportunity_id: d.opportunity_id, to: e.target.value })} className="border border-gray-200 rounded px-1 py-0.5 text-xs bg-white">{STAGES.map((x) => <option key={x} value={x}>{label(x)}</option>)}</select>;
  }
  void act;
}
