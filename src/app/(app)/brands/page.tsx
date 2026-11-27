"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { PageHeader, Btn, DataTable, BrandLink, CampaignLink, OwnerLink, StatusChip, StageChip, Select, Tabs, Menu, Chip, outcomeColor } from "@/components/ui";
import { inr, fdate, label } from "@/lib/format";

const TABS = ["all", "qualified", "engaged", "unreviewed", "dormant", "unqualified", "do_not_contact"] as const;

export default function Brands() {
  const { snap, db, href, openModal } = useApp();
  const router = useRouter();
  const p = useSearchParams();
  const s = snap!;
  const [tab, setTab] = useState<(typeof TABS)[number]>((p.get("status") as (typeof TABS)[number]) ?? "all");
  const [ind, setInd] = useState(p.get("industry") ?? "");
  const [owner, setOwner] = useState(p.get("owner") ?? "");
  const [camp, setCamp] = useState(p.get("campaign") ?? "");
  const [hasDeal, setHasDeal] = useState(p.get("has_deal") === "1");
  const [noTouch, setNoTouch] = useState(false);
  const dealStage = p.get("deal_stage");
  const ids = p.get("ids")?.split(",");

  const campBrands = useMemo(() => (camp ? new Set(s.interactions.filter((i) => i.sponsor_campaign_id === camp).map((i) => i.brand_id)) : null), [s, camp]);
  const base = s.brandRows.filter((b) => (!ind || b.industry === ind) && (!owner || b.owner_id === owner) && (!campBrands || campBrands.has(b.brand_id)) && (!hasDeal || b.deal_id) && (!noTouch || b.days_since_touch == null || b.days_since_touch >= 14) && (!dealStage || b.deal_stage === dealStage) && (!ids || ids.includes(b.brand_id)));
  const count = (t: string) => (t === "all" ? base.length : t === "do_not_contact" ? base.filter((b) => b.do_not_contact).length : base.filter((b) => b.status === t).length);
  const rows = tab === "all" ? base : tab === "do_not_contact" ? base.filter((b) => b.do_not_contact) : base.filter((b) => b.status === tab);

  return (
    <div>
      <PageHeader title="Brands" sub={`${s.brands.length} brands`} right={<><Btn onClick={() => openModal({ type: "brand" })}>+ New brand</Btn><Btn variant="primary" onClick={() => openModal({ type: "log" })}>Log interaction</Btn></>} />
      <Tabs tabs={TABS.map((t) => ({ key: t, label: <>{t === "all" ? "All" : t === "do_not_contact" ? "Do not contact" : label(t)} <span className="text-xs text-gray-400">{count(t)}</span></> }))} value={tab} onChange={setTab} />
      {(dealStage || ids) && <div className="text-xs mb-2">Filtered from a chart: {dealStage ? `deal stage = ${label(dealStage)}` : `${ids!.length} brands`} <button className="text-indigo-700 underline" onClick={() => router.push(href("/brands"))}>clear</button></div>}
      <DataTable rows={rows} rowKey={(r) => r.brand_id} defaultSort="last" csvName="brands" searchText={(r) => `${r.brand_name} ${r.industry} ${r.owner_name}`} onRowClick={(r) => router.push(href(`/brands/${r.brand_id}`))}
        filters={<>
          <Select value={ind} onChange={setInd} placeholder="All industries" options={[...new Set(db!.brands.map((b) => b.industry))].sort().map((x) => ({ value: x, label: x }))} />
          <Select value={owner} onChange={setOwner} placeholder="All owners" options={db!.team.map((t) => ({ value: t.owner_id, label: t.owner_name }))} />
          <Select value={camp} onChange={setCamp} placeholder="All campaigns" options={db!.campaigns.map((c) => ({ value: c.sponsor_campaign_id, label: c.campaign_name }))} />
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={hasDeal} onChange={(e) => setHasDeal(e.target.checked)} />Has deal</label>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={noTouch} onChange={(e) => setNoTouch(e.target.checked)} />No touch in 14+ days</label>
        </>}
        cols={[
          { key: "brand", label: "Brand", sort: (r) => r.brand_name, render: (r) => <span className="flex items-center gap-1"><BrandLink id={r.brand_id} name={r.brand_name} />{r.do_not_contact && <Chip color="black" title="At least one contact opted out">DNC</Chip>}</span> },
          { key: "industry", label: "Industry", sort: (r) => r.industry },
          { key: "owner", label: "Owner", sort: (r) => r.owner_name, render: (r) => <OwnerLink id={r.owner_id} /> },
          { key: "status", label: "Status", sort: (r) => r.status, render: (r) => <StatusChip status={r.status} /> },
          { key: "contacts", label: "Contacts", sort: (r) => r.contacts },
          { key: "last", label: "Last interaction", sort: (r) => r.last_interaction_at, render: (r) => r.last_interaction_at ? <span>{fdate(r.last_interaction_at)} <span className="text-xs text-gray-500">{label(r.last_event)}</span></span> : "—" },
          { key: "outcome", label: "Last outcome", sort: (r) => r.last_outcome, render: (r) => (r.last_outcome ? <Chip color={outcomeColor(r.last_outcome)}>{label(r.last_outcome)}</Chip> : "—") },
          { key: "stage", label: "Deal stage", sort: (r) => r.deal_stage, render: (r) => <StageChip stage={r.deal_stage} /> },
          { key: "value", label: "Deal value", sort: (r) => r.deal_value, render: (r) => <span className="tabular">{r.deal_value != null ? inr(r.deal_value) : "—"}</span> },
          { key: "next", label: "Next contact", sort: (r) => r.next_contact?.date ?? null, render: (r) => fdate(r.next_contact?.date) },
          { key: "camp", label: "Source campaign", sort: (r) => r.source_campaign, render: (r) => <CampaignLink id={r.source_campaign_id} /> },
          { key: "menu", label: "", render: (r) => <Menu items={[
            { label: "Log interaction", onClick: () => openModal({ type: "log", prefill: { brand_id: r.brand_id } }) },
            { label: "Create task", onClick: () => openModal({ type: "task", prefill: { linked_type: "brand", linked_id: r.brand_id, title: `Follow up ${r.brand_name}` } }) },
            { label: "Change qualification status", onClick: () => openModal({ type: "status", brand_id: r.brand_id }) },
            { label: "Open deal", onClick: () => router.push(href(`/deals/${r.deal_id}`)), hidden: !r.deal_id },
          ]} /> },
        ]} />
    </div>
  );
}
