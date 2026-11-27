"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { PageHeader, Btn, DataTable, CampaignLink, OwnerLink, FlagChip, Metric, Chip, cx } from "@/components/ui";
import { CompareBars } from "@/components/charts";
import { inr, pct, fdate } from "@/lib/format";

export default function Campaigns() {
  const { snap, href, openModal, isLead, user, act } = useApp();
  const router = useRouter();
  const s = snap!;
  const [view, setView] = useState<"table" | "chart">("table");
  const rows = s.campaignRows;
  return (
    <div>
      <PageHeader title="Campaigns" sub={`${rows.length} sponsor acquisition campaigns`} right={<Btn variant="primary" onClick={() => openModal({ type: "campaign" })}>+ New campaign</Btn>} />
      <div className="grid grid-cols-3 gap-3 mb-4">
        <Metric label="Active campaigns" value={rows.filter((r) => r.status === "Active").length} />
        <Metric label="Flagged Scale" value={rows.filter((r) => r.flag === "Scale").length} tone="green" formula="≥ min finished deals and win rate ≥ team win rate" />
        <Metric label="Flagged Stop (review)" value={rows.filter((r) => r.flag === "Stop (review)").length} tone="red" formula="≥ min deals opened with 0 won, or reply rate < half the team average" />
      </div>
      <div className="flex rounded-lg border border-gray-300 overflow-hidden w-fit mb-3">{(["table", "chart"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={cx("px-3 py-1.5 text-sm", view === v ? "bg-indigo-600 text-white" : "bg-white")}>{v === "table" ? "Table" : "Compare chart"}</button>)}</div>
      {view === "table" ? (
        <DataTable rows={rows} rowKey={(r) => r.sponsor_campaign_id} defaultSort="won" csvName="campaigns" onRowClick={(r) => router.push(href(`/campaigns/${r.sponsor_campaign_id}`))}
          cols={[
            { key: "name", label: "Campaign", sort: (r) => r.campaign_name, render: (r) => <CampaignLink id={r.sponsor_campaign_id} /> },
            { key: "ch", label: "Channel", sort: (r) => r.channel, render: (r) => <Chip>{r.channel}</Chip> },
            { key: "owner", label: "Owner", sort: (r) => r.owner_name, render: (r) => <OwnerLink id={r.owner_id} /> },
            { key: "dates", label: "Planned dates", sort: (r) => r.planned_start_at, render: (r) => <span className="text-xs">{fdate(r.planned_start_at)} – {fdate(r.planned_end_at)}</span> },
            { key: "status", label: "Status", sort: (r) => r.status, render: (r) => (isLead || r.owner_id === user!.owner_id ? <select onClick={(e) => e.stopPropagation()} value={r.status} onChange={(e) => act("update_campaign", { sponsor_campaign_id: r.sponsor_campaign_id, status: e.target.value })} className="text-xs border rounded px-1 py-0.5">{["Active", "Paused", "Stopped"].map((x) => <option key={x}>{x}</option>)}</select> : <Chip>{r.status}</Chip>) },
            { key: "reach", label: "Brands reached", sort: (r) => r.brands_reached },
            { key: "reply", label: "Reply rate", sort: (r) => r.reply_rate, render: (r) => pct(r.reply_rate) },
            { key: "meet", label: "Meetings held", sort: (r) => r.meetings_held },
            { key: "deals", label: "Deals opened", sort: (r) => r.deals_opened },
            { key: "conf", label: "Confirmed", sort: (r) => r.confirmed },
            { key: "win", label: "Win rate", sort: (r) => r.win_rate, render: (r) => <span title={`${r.confirmed} of ${r.finished} finished`}>{pct(r.win_rate)}</span> },
            { key: "won", label: "Rs won", sort: (r) => r.rs_won, render: (r) => <span className="tabular">{inr(r.rs_won)}</span> },
            { key: "flag", label: "Flag", sort: (r) => r.flag, render: (r) => <FlagChip flag={r.flag} reason={r.flag_reason} /> },
            { key: "dec", label: "Last decision", sort: (r) => r.last_decision?.decided_at ?? null, render: (r) => (r.last_decision ? <span className="text-xs">{r.last_decision.decision} · {fdate(r.last_decision.decided_at)}</span> : <span className="text-gray-400 text-xs">—</span>) },
          ]} />
      ) : (
        <div className="bg-white border rounded-xl p-4"><CompareBars data={rows.map((r) => ({ name: r.campaign_name, reply: r.reply_rate, win: r.win_rate }))} teamReply={s.teamReplyRate} teamWin={s.teamWinRate} /><p className="text-[11px] text-gray-400">Win rate is blank for campaigns with no finished deals. Reply rate = brands replied / brands reached in that campaign.</p></div>
      )}
      <p className="text-xs text-gray-500 mt-3">Deals, confirmed, win rate and Rs won use each deal&apos;s originating campaign. Spend per campaign is not in the data.</p>
    </div>
  );
}
