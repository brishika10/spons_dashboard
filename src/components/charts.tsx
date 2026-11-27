"use client";
import React from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, ReferenceLine, Legend, LabelList, Cell } from "recharts";
import { fdateShort, inrShort, pct, fdate } from "@/lib/format";
import { cx } from "./ui";

// Validated categorical palette (dataviz skill reference instance), fixed order.
export const SERIES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];
export const STATUS = { good: "#0ca30c", warning: "#fab219", serious: "#ec835a", critical: "#d03b3b" };
const GRID = "#ebebea", INK2 = "#52514e";
const axis = { tick: { fontSize: 11, fill: INK2 }, axisLine: false, tickLine: false } as const;
const tipStyle = { contentStyle: { fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }, cursor: { fill: "rgba(0,0,0,0.04)" } };

/** Horizontal bars with count labels; click a bar to filter. */
export function HBars({ data, valueKey, labelKey, countKey, onClick, active, format = inrShort, height }: { data: Record<string, unknown>[]; valueKey: string; labelKey: string; countKey?: string; onClick?: (label: string) => void; active?: string | null; format?: (n: number) => string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height ?? Math.max(140, data.length * 34 + 20)}>
      <BarChart data={data} layout="vertical" margin={{ left: 4, right: 70, top: 4, bottom: 4 }} barCategoryGap={6}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey={labelKey} width={170} {...axis} />
        <Tooltip {...tipStyle} formatter={(v: number, _n, p) => [`${format(v)}${countKey ? ` · ${p.payload[countKey]} deals` : ""}`, ""]} />
        <Bar dataKey={valueKey} radius={[0, 4, 4, 0]} minPointSize={2} onClick={(d) => onClick?.(String((d as unknown as Record<string, unknown>)[labelKey]))} style={{ cursor: onClick ? "pointer" : undefined }}>
          {data.map((d, i) => <Cell key={i} fill={SERIES[0]} fillOpacity={!active || active === d[labelKey] ? 1 : 0.3} />)}
          <LabelList dataKey={valueKey} position="right" formatter={(v: number) => (v ? format(v) : "0")} style={{ fontSize: 11, fill: INK2 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Funnel of distinct brands (HTML bars: count, conversion and drop between stages, biggest drop outlined). */
export function Funnel({ stages, onClick }: { stages: { key: string; label: string; count: number; conversion: number | null; drop: number | null; biggest_drop: boolean }[]; onClick?: (key: string) => void }) {
  const max = Math.max(1, ...stages.map((s) => s.count));
  return (
    <div className="space-y-1">
      {stages.map((s, i) => (
        <div key={s.key}>
          {i > 0 && <div className="text-[11px] text-gray-500 pl-32 py-0.5">↓ {pct(s.conversion)} converted · {s.drop ?? 0} dropped</div>}
          <button onClick={() => onClick?.(s.key)} className="w-full flex items-center gap-2 group" title={`${s.label}: ${s.count} brands`}>
            <span className="w-28 text-right text-xs text-gray-600 shrink-0">{s.label}</span>
            <span className="flex-1 h-7 bg-gray-50 rounded relative">
              <span className={cx("absolute left-0 top-0 h-full rounded group-hover:opacity-85 transition-all", s.biggest_drop && "ring-2 ring-red-500")} style={{ width: `${(s.count / max) * 100}%`, background: SERIES[0] }} />
              <span className="absolute left-2 top-1 text-xs font-semibold text-white mix-blend-normal" style={{ textShadow: "0 0 2px rgba(0,0,0,.4)" }}>{s.count}</span>
              {s.biggest_drop && <span className="absolute right-2 top-1 text-[11px] font-semibold text-red-600">Biggest drop</span>}
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}

/** Two aligned single-axis charts (no dual axis): cumulative confirmed count vs goal, and cumulative confirmed value. */
export function TrendCharts({ data, asOf, festStart }: { data: { date: string; confirmed: number; value: number; goal: number }[]; asOf: string; festStart: string }) {
  const ticks = data.filter((_, i) => i % 7 === 0).map((d) => d.date);
  const marks = (<>{festStart <= (data[data.length - 1]?.date ?? "") && <ReferenceLine x={festStart} stroke={STATUS.serious} strokeDasharray="3 3" label={{ value: "Fest", fontSize: 10, fill: INK2, position: "insideTopLeft" }} />}<ReferenceLine x={asOf} stroke="#9ca3af" label={{ value: "As of", fontSize: 10, fill: INK2, position: "insideTopRight" }} /></>);
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div>
        <div className="text-xs text-gray-500 mb-1">Confirmed partnerships (cumulative) vs goal</div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ left: -20, right: 10, top: 10, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="date" ticks={ticks} tickFormatter={fdateShort} {...axis} />
            <YAxis allowDecimals={false} {...axis} />
            <Tooltip contentStyle={tipStyle.contentStyle} labelFormatter={(l) => fdate(String(l))} formatter={(v: number, n) => [v, n === "goal" ? "Goal" : "Confirmed"]} />
            <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => (v === "goal" ? "Goal" : "Confirmed")} />
            <Line type="stepAfter" dataKey="goal" stroke={INK2} strokeDasharray="5 4" strokeWidth={1.5} dot={false} />
            <Line type="stepAfter" dataKey="confirmed" stroke={SERIES[0]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            {marks}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div>
        <div className="text-xs text-gray-500 mb-1">Confirmed value (cumulative, Rs)</div>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ left: 0, right: 10, top: 10, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="date" ticks={ticks} tickFormatter={fdateShort} {...axis} />
            <YAxis tickFormatter={(v) => inrShort(v).replace("Rs ", "")} {...axis} />
            <Tooltip contentStyle={tipStyle.contentStyle} labelFormatter={(l) => fdate(String(l))} formatter={(v: number) => [inrShort(v), "Confirmed value"]} />
            <Line type="stepAfter" dataKey="value" stroke={SERIES[2]} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            {marks}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function ReplyMix({ outcomes, optOuts }: { outcomes: { outcome: string; count: number }[]; optOuts: number }) {
  const total = outcomes.reduce((s, o) => s + o.count, 0) || 1;
  const colors: Record<string, string> = { positive: SERIES[2], neutral: "#b9b8b2", not_interested: SERIES[1], wrong_contact: SERIES[3] };
  return (
    <div>
      <div className="flex h-7 rounded overflow-hidden gap-[2px]">{outcomes.filter((o) => o.count).map((o) => <div key={o.outcome} title={`${o.outcome.replace("_", " ")}: ${o.count}`} style={{ width: `${(o.count / total) * 100}%`, background: colors[o.outcome] }} />)}</div>
      <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-600">{outcomes.map((o) => <span key={o.outcome} className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: colors[o.outcome] }} />{o.outcome.replace("_", " ")} <b className="tabular">{o.count}</b> ({pct(o.count / total)})</span>)}<span className="flex items-center gap-1">⛔ opt-outs <b>{optOuts}</b></span></div>
    </div>
  );
}

export function WeeklyBars({ data }: { data: { week: string; outreach: number; replies: number; meetings: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ left: -20, right: 4, top: 8, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="week" tickFormatter={fdateShort} {...axis} />
        <YAxis allowDecimals={false} {...axis} />
        <Tooltip {...tipStyle} labelFormatter={(l) => `Week of ${fdate(String(l))}`} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Bar dataKey="outreach" name="Outreach sent" fill={SERIES[0]} radius={[4, 4, 0, 0]} />
        <Bar dataKey="replies" name="Replies" fill={SERIES[1]} radius={[4, 4, 0, 0]} />
        <Bar dataKey="meetings" name="Meetings held" fill={SERIES[2]} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Grouped bars (reply rate, win rate) per campaign with team-average reference lines. */
export function CompareBars({ data, teamReply, teamWin }: { data: { name: string; reply: number | null; win: number | null }[]; teamReply: number | null; teamWin: number | null }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data.map((d) => ({ ...d, reply: d.reply == null ? null : Math.round(d.reply * 100), win: d.win == null ? null : Math.round(d.win * 100) }))} margin={{ left: -10, right: 10, top: 10, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="name" {...axis} interval={0} tick={{ fontSize: 10, fill: INK2 }} />
        <YAxis unit="%" domain={[0, 100]} {...axis} />
        <Tooltip {...tipStyle} formatter={(v) => (v == null ? "no finished deals" : `${v}%`)} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {teamReply != null && <ReferenceLine y={Math.round(teamReply * 100)} stroke={SERIES[0]} strokeDasharray="4 3" label={{ value: `team reply ${pct(teamReply)}`, fontSize: 10, fill: INK2, position: "insideTopRight" }} />}
        {teamWin != null && <ReferenceLine y={Math.round(teamWin * 100)} stroke={SERIES[1]} strokeDasharray="4 3" label={{ value: `team win ${pct(teamWin)}`, fontSize: 10, fill: INK2, position: "insideBottomRight" }} />}
        <Bar dataKey="reply" name="Reply rate" fill={SERIES[0]} radius={[4, 4, 0, 0]} />
        <Bar dataKey="win" name="Win rate" fill={SERIES[1]} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Ring({ value, label: l, sub }: { value: number | null; label: string; sub: string }) {
  const v = Math.max(0, Math.min(1, value ?? 0)); const r = 42, c = 2 * Math.PI * r;
  const color = (value ?? 0) >= 1 ? STATUS.good : (value ?? 0) >= 0.8 ? STATUS.warning : STATUS.critical;
  return (
    <div className="flex flex-col items-center">
      <svg width={110} height={110} viewBox="0 0 110 110"><circle cx={55} cy={55} r={r} fill="none" stroke="#eef0f2" strokeWidth={10} /><circle cx={55} cy={55} r={r} fill="none" stroke={color} strokeWidth={10} strokeDasharray={`${v * c} ${c}`} strokeLinecap="round" transform="rotate(-90 55 55)" /><text x={55} y={60} textAnchor="middle" fontSize={20} fontWeight={600} fill="#111827">{pct(value)}</text></svg>
      <div className="text-sm font-medium">{l}</div><div className="text-xs text-gray-500">{sub}</div>
    </div>
  );
}
