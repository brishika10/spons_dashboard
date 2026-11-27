"use client";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { useAttention } from "@/components/AppShell";
import { FixButtons } from "@/components/FixButtons";
import { Card, PageHeader, Btn, Select, Tabs, Menu, FlagChip, OwnerLink, CampaignLink, Chip, Empty, cx } from "@/components/ui";
import { HBars } from "@/components/charts";
import { attentionItems } from "@/lib/calc";
import { inrShort, pct, fdate } from "@/lib/format";

export default function Attention() {
  const { snap, db, user, asOf, askAI, openModal, isLead, act } = useApp();
  const p = useSearchParams();
  const s = snap!;
  const [owner, setOwner] = useState(p.get("owner") ?? "");
  const [type, setType] = useState("");
  const [tab, setTab] = useState<"active" | "dismissed">("active");
  const active = useAttention();
  const dismissedKeys = new Map(db!.dismissed.filter((d) => d.user_id === user!.user_id).map((d) => [d.item_key, d]));
  const all = useMemo(() => attentionItems(s), [s]);
  const list = (tab === "active" ? active : all.filter((i) => dismissedKeys.has(i.key))).filter((i) => (!owner || i.owner_id === owner) && (!type || i.type === type));
  const types = [...new Set(all.map((i) => i.type))];
  const maxLoad = Math.max(...s.ownerRows.map((o) => o.open_deals + o.overdue_tasks));
  const effort = s.campaignRows.map((c) => ({ name: c.campaign_name, value: c.confirmed_per_10_reached ?? 0 })).sort((a, b) => b.value - a.value);

  return (
    <div>
      <PageHeader title="Needs Attention" sub={`${active.length} items need action as of ${fdate(asOf)}`} right={<>
        <Select value={owner} onChange={setOwner} placeholder="All owners" options={db!.team.map((t) => ({ value: t.owner_id, label: t.owner_name }))} />
        <Select value={type} onChange={setType} placeholder="All types" options={types.map((t) => ({ value: t, label: t }))} />
        <Btn variant="primary" onClick={() => askAI("What should we focus on first and why?")}>Ask AI to prioritise</Btn>
        {isLead && <Btn onClick={() => openModal({ type: "settings" })}>Thresholds</Btn>}
      </>} />
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2">
          <Tabs tabs={[{ key: "active", label: `Active (${active.length})` }, { key: "dismissed", label: `Dismissed (${all.filter((i) => dismissedKeys.has(i.key)).length})` }]} value={tab} onChange={setTab} />
          <div className="flex flex-wrap gap-1 mb-3">{types.map((t) => { const n = active.filter((i) => i.type === t && (!owner || i.owner_id === owner)).length; return <button key={t} onClick={() => setType(type === t ? "" : t)} className={cx("text-xs px-2 py-0.5 rounded-full border", type === t ? "bg-indigo-600 text-white border-indigo-600" : "bg-white border-gray-300 text-gray-600")}>{t} {n}</button>; })}</div>
          <div className="space-y-2">
            {list.map((i) => (
              <div key={i.key} className="bg-white border border-gray-200 rounded-xl flex overflow-hidden shadow-sm">
                <div className={cx("w-1.5 shrink-0", i.severity === "High" ? "bg-red-500" : i.severity === "Medium" ? "bg-amber-500" : "bg-gray-300")} />
                <div className="flex-1 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs"><Chip color={i.severity === "High" ? "red" : i.severity === "Medium" ? "amber" : "gray"}>{i.severity}</Chip><span className="text-gray-500">{i.type}</span>{i.value > 0 && <span className="text-gray-400">· {inrShort(i.value)} at stake</span>}</div>
                      <div className="font-medium text-sm mt-1">{i.headline}</div>
                      <div className="text-xs text-gray-600 mt-0.5">{i.evidence}</div>
                      <div className="text-[11px] text-gray-400 mt-0.5">Rule: {i.threshold} · Owner: {i.owner_id ? <OwnerLink id={i.owner_id} /> : "Team"}</div>
                      {tab === "dismissed" && <div className="text-[11px] text-gray-500 mt-1">Dismissed {fdate(dismissedKeys.get(i.key)!.dismissed_at)}: {dismissedKeys.get(i.key)!.reason}</div>}
                    </div>
                    {tab === "active" ? <Menu items={[{ label: "Dismiss…", onClick: () => openModal({ type: "dismiss", item_key: i.key }) }]} /> : <Btn size="sm" onClick={() => act("restore_item", { item_key: i.key }, { toast: "Restored." })}>Restore</Btn>}
                  </div>
                  <div className="mt-2"><FixButtons item={i} /></div>
                </div>
              </div>
            ))}
            {!list.length && <Empty text={tab === "active" ? "Nothing needs attention for this filter." : "No dismissed items."} />}
          </div>
        </div>
        <div className="space-y-4">
          <Card title="Campaign flags">
            <div className="text-xs text-gray-500 mb-2">Team average: win rate {pct(s.teamWinRate)} · reply rate {pct(s.teamReplyRate)}</div>
            <ul className="divide-y divide-gray-100">
              {s.campaignRows.map((c) => (
                <li key={c.sponsor_campaign_id} className="py-2.5" title={`${c.flag}: ${c.flag_reason}`}>
                  <div className="flex items-start justify-between gap-2">
                    <CampaignLink id={c.sponsor_campaign_id} className="text-sm font-medium min-w-0" />
                    <FlagChip flag={c.flag} reason={c.flag_reason} />
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="text-xs text-gray-500 tabular">Win {pct(c.win_rate)} · Reply {pct(c.reply_rate)} · {c.deals_opened} deals, {c.finished} finished</span>
                    <button className="text-xs text-indigo-700 hover:underline shrink-0" onClick={() => openModal({ type: "campaign", sponsor_campaign_id: c.sponsor_campaign_id, tab: "decision" })}>Decide</button>
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-gray-400 mt-2">Flags are suggestions; a person records the decision. Hover a row for the rule and numbers.</p>
          </Card>
          <Card title="Team workload">
            <table className="w-full text-sm"><thead className="text-xs text-gray-500"><tr><th className="text-left">Owner</th><th>Open</th><th>Open Rs</th><th>Overdue</th><th>Week</th><th>Won (mo)</th>{isLead && <th />}</tr></thead>
              <tbody>{s.ownerRows.map((o) => <tr key={o.owner_id} className={cx("border-t", o.open_deals + o.overdue_tasks === maxLoad && maxLoad > 0 && "bg-amber-50")}>
                <td className="py-1.5"><OwnerLink id={o.owner_id} /></td><td className="text-center tabular">{o.open_deals}</td><td className="text-center tabular">{inrShort(o.open_value)}</td><td className={cx("text-center tabular", o.overdue_tasks > 0 && "text-red-600")}>{o.overdue_tasks}</td><td className="text-center tabular">{o.due_this_week}</td><td className="text-center tabular">{o.confirmed_this_month}</td>
                {isLead && <td><Btn size="sm" variant="ghost" onClick={() => openModal({ type: "reassign", owner_id: o.owner_id })}>Reassign</Btn></td>}</tr>)}</tbody></table>
          </Card>
          <Card title="Where to put effort"><div className="text-xs text-gray-500 mb-1">Confirmed deals per 10 brands reached, by campaign</div><HBars data={effort} labelKey="name" valueKey="value" format={(n) => n.toFixed(1)} /><p className="text-[11px] text-gray-400">Effort is measured as brands reached; spend and hours are not in the data.</p></Card>
        </div>
      </div>
    </div>
  );
}
