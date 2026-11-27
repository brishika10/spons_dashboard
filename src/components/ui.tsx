"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useApp } from "./AppContext";
import { toCSV, download, label } from "@/lib/format";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ---------- links (keep ?asof in every URL) ----------
export function L({ href, children, className, title }: { href: string; children: React.ReactNode; className?: string; title?: string }) {
  const { href: h } = useApp();
  return <Link href={h(href)} className={cx("hover:underline", className)} title={title} onClick={(e) => e.stopPropagation()}>{children}</Link>;
}
export function BrandLink({ id, name, className }: { id: string; name?: string; className?: string }) {
  const { db } = useApp();
  return <L href={`/brands/${id}`} className={cx("text-indigo-700", className)}>{name ?? db?.brands.find((b) => b.brand_id === id)?.brand_name ?? id}</L>;
}
export function DealLink({ id, name, className }: { id: string; name?: string; className?: string }) {
  const { db } = useApp();
  return <L href={`/deals/${id}`} className={cx("text-indigo-700", className)}>{name ?? db?.opportunities.find((o) => o.opportunity_id === id)?.opportunity_name ?? id}</L>;
}
export function CampaignLink({ id, className }: { id: string | null | undefined; className?: string }) {
  const { db } = useApp();
  if (!id) return <span>—</span>;
  return <L href={`/campaigns/${id}`} className={cx("text-indigo-700", className)}>{db?.campaigns.find((c) => c.sponsor_campaign_id === id)?.campaign_name ?? id}</L>;
}
export function OwnerLink({ id }: { id: string | null | undefined }) {
  const { db } = useApp();
  if (!id) return <span className="text-gray-400">—</span>;
  const name = db?.team.find((t) => t.owner_id === id)?.owner_name ?? id;
  return <L href={`/tasks?owner=${id}&tab=all`} className="text-gray-800" title="Open this owner's tasks"><Avatar name={name} /> {name}</L>;
}
export function ContactLink({ id }: { id: string | null | undefined }) {
  const { db, openDrawer } = useApp();
  if (!id) return <span className="text-gray-400">—</span>;
  const c = db?.contacts.find((x) => x.contact_id === id);
  return <button className="text-indigo-700 hover:underline text-left" onClick={(e) => { e.stopPropagation(); openDrawer({ type: "contact", id }); }}>{c?.contact_name ?? id}</button>;
}
export function Avatar({ name, size = 18 }: { name: string; size?: number }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  const colors = ["bg-indigo-500", "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-sky-500", "bg-violet-500"];
  const c = colors[name.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0) % colors.length];
  return <span className={cx("inline-flex items-center justify-center rounded-full text-white font-semibold align-middle", c)} style={{ width: size, height: size, fontSize: size * 0.45 }}>{initials}</span>;
}

// ---------- basic blocks ----------
export function Card({ title, right, children, className, pad = true }: { title?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx("bg-white rounded-xl border border-gray-200 shadow-sm", className)}>
      {(title || right) && <header className="flex items-center justify-between px-4 pt-3 pb-2 gap-2"><h3 className="font-semibold text-[14px] text-gray-800">{title}</h3><div className="flex items-center gap-2 text-sm">{right}</div></header>}
      <div className={pad ? "px-4 pb-4" : ""}>{children}</div>
    </section>
  );
}
export function Btn({ children, onClick, variant = "default", size = "md", disabled, type = "button", title, className }: { children: React.ReactNode; onClick?: (e: React.MouseEvent) => void; variant?: "primary" | "default" | "ghost" | "danger"; size?: "sm" | "md"; disabled?: boolean; type?: "button" | "submit"; title?: string; className?: string }) {
  const v = { primary: "bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-600", default: "bg-white text-gray-800 hover:bg-gray-50 border-gray-300", ghost: "bg-transparent text-gray-700 hover:bg-gray-100 border-transparent", danger: "bg-white text-red-600 hover:bg-red-50 border-red-300" }[variant];
  return <button type={type} title={title} disabled={disabled} onClick={onClick} className={cx("inline-flex items-center gap-1.5 rounded-lg border font-medium transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap", size === "sm" ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm", v, className)}>{children}</button>;
}
const CHIP: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-200", red: "bg-red-50 text-red-700 border-red-200", amber: "bg-amber-50 text-amber-800 border-amber-200",
  blue: "bg-sky-50 text-sky-700 border-sky-200", gray: "bg-gray-100 text-gray-700 border-gray-200", violet: "bg-violet-50 text-violet-700 border-violet-200", black: "bg-gray-900 text-white border-gray-900", indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
};
export function Chip({ children, color = "gray", title, className }: { children: React.ReactNode; color?: keyof typeof CHIP | string; title?: string; className?: string }) {
  return <span title={title} className={cx("inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap", CHIP[color] ?? CHIP.gray, className)}>{children}</span>;
}
export const stageColor = (s: string | null | undefined) => ({ prospecting: "gray", contacted: "blue", proposal_sent: "violet", negotiating: "amber", partner_confirmed: "green", lost: "red", withdrawn: "red" }[s ?? ""] ?? "gray");
export const StageChip = ({ stage }: { stage: string | null | undefined }) => (stage ? <Chip color={stageColor(stage)}>{stage === "partner_confirmed" ? "Confirmed" : label(stage)}</Chip> : <span className="text-gray-400">—</span>);
export const statusColor = (s: string) => ({ qualified: "green", engaged: "blue", unreviewed: "gray", dormant: "amber", unqualified: "red" }[s] ?? "gray");
export const StatusChip = ({ status }: { status: string }) => <Chip color={statusColor(status)}>{label(status)}</Chip>;
export const flagColor = (f: string) => ({ Scale: "green", Change: "amber", "Stop (review)": "red", "Too early": "gray" }[f] ?? "gray");
export const FlagChip = ({ flag, reason }: { flag: string; reason?: string }) => <Chip color={flagColor(flag)} title={reason}>{flag}</Chip>;
export const outcomeColor = (o: string | null | undefined) => ({ positive: "green", neutral: "gray", not_interested: "red", wrong_contact: "red", do_not_contact: "black", attended: "green", scheduled: "blue", interest_submitted: "green", introduced: "blue" }[o ?? ""] ?? "gray");
export const PriorityChip = ({ p }: { p: string }) => <Chip color={p === "High" ? "red" : p === "Medium" ? "amber" : "gray"}>{p}</Chip>;

export function Info({ text }: { text: string }) {
  return <span title={text} className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-gray-300 text-[10px] text-gray-500 cursor-help ml-1 align-middle">i</span>;
}

export function Metric({ label: l, value, sub, formula, onClick, tone, flash, children }: { label: string; value: React.ReactNode; sub?: React.ReactNode; formula?: string; onClick?: () => void; tone?: "green" | "amber" | "red" | "neutral" | "muted"; flash?: "up" | "down" | null; children?: React.ReactNode }) {
  const t = { green: "border-l-emerald-500", amber: "border-l-amber-500", red: "border-l-red-500", neutral: "border-l-indigo-400", muted: "border-l-gray-300" }[tone ?? "neutral"];
  return (
    <div onClick={onClick} className={cx("bg-white rounded-xl border border-gray-200 border-l-4 shadow-sm px-4 py-3", t, onClick && "cursor-pointer hover:shadow-md transition", flash === "up" && "flash-up", flash === "down" && "flash-down", tone === "muted" && "bg-gray-50")}>
      <div className="text-xs text-gray-500 font-medium flex items-center">{l}{formula && <Info text={formula} />}</div>
      <div className={cx("text-2xl font-semibold tabular mt-1", tone === "muted" && "text-gray-400 text-base")}>{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
      {children}
    </div>
  );
}

export function Progress({ value, color = "bg-indigo-500" }: { value: number; color?: string }) {
  return <div className="h-2 rounded-full bg-gray-100 overflow-hidden"><div className={cx("h-full rounded-full transition-all", color)} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} /></div>;
}
export const goalTone = (p: number | null | undefined): "green" | "amber" | "red" => (p == null ? "red" : p >= 1 ? "green" : p >= 0.8 ? "amber" : "red");

export function Empty({ text, action }: { text: string; action?: React.ReactNode }) {
  return <div className="text-center text-sm text-gray-500 py-8 flex flex-col items-center gap-2"><div>{text}</div>{action}</div>;
}
export function Skeleton({ h = 80, className }: { h?: number; className?: string }) { return <div className={cx("skeleton", className)} style={{ height: h }} />; }

export function PageHeader({ title, sub, right, crumbs }: { title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; crumbs?: { href: string; label: string }[] }) {
  return (
    <div className="mb-4">
      {crumbs && <div className="text-xs text-gray-500 mb-1">{crumbs.map((c, i) => <span key={i}><L href={c.href} className="text-gray-500">{c.label}</L> › </span>)}</div>}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-xl font-semibold text-gray-900">{title}</h1>{sub && <p className="text-sm text-gray-500 mt-0.5">{sub}</p>}</div>
        {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: React.ReactNode }[]; value: T; onChange: (k: T) => void }) {
  return <div className="flex flex-wrap gap-1 border-b border-gray-200 mb-3">{tabs.map((t) => <button key={t.key} onClick={() => onChange(t.key)} className={cx("px-3 py-1.5 text-sm -mb-px border-b-2", value === t.key ? "border-indigo-600 text-indigo-700 font-medium" : "border-transparent text-gray-500 hover:text-gray-800")}>{t.label}</button>)}</div>;
}

export function Select({ value, onChange, options, className, placeholder }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string; placeholder?: string }) {
  return <select value={value} onChange={(e) => onChange(e.target.value)} className={cx("border border-gray-300 rounded-lg px-2 py-1.5 text-sm bg-white", className)}>{placeholder != null && <option value="">{placeholder}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
}

export function Menu({ items }: { items: { label: string; onClick: () => void; hidden?: boolean; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, []);
  return (
    <div className="relative inline-block" ref={ref}>
      <button onClick={(e) => { e.stopPropagation(); setOpen(!open); }} className="px-1.5 py-0.5 rounded hover:bg-gray-100 text-gray-500">⋯</button>
      {open && <div className="absolute right-0 z-30 mt-1 w-44 bg-white border border-gray-200 rounded-lg shadow-lg py-1 text-sm">{items.filter((i) => !i.hidden).map((i) => <button key={i.label} onClick={(e) => { e.stopPropagation(); setOpen(false); i.onClick(); }} className={cx("block w-full text-left px-3 py-1.5 hover:bg-gray-50", i.danger && "text-red-600")}>{i.label}</button>)}</div>}
    </div>
  );
}

// ---------- data table ----------
export interface Col<T> { key: string; label: string; render?: (r: T) => React.ReactNode; sort?: (r: T) => string | number | null; csv?: (r: T) => unknown; className?: string }
export function DataTable<T>({ rows, cols, rowKey, onRowClick, defaultSort, defaultDir = "desc", searchText, filters, pageSize = 25, csvName, empty, toolbar, selectable, selected, onSelect }: {
  rows: T[]; cols: Col<T>[]; rowKey: (r: T) => string; onRowClick?: (r: T) => void; defaultSort?: string; defaultDir?: "asc" | "desc"; searchText?: (r: T) => string;
  filters?: React.ReactNode; pageSize?: number; csvName?: string; empty?: React.ReactNode; toolbar?: React.ReactNode; selectable?: boolean; selected?: Set<string>; onSelect?: (s: Set<string>) => void;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<string | undefined>(defaultSort);
  const [dir, setDir] = useState<"asc" | "desc">(defaultDir);
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    let r = rows;
    if (q && searchText) { const n = q.toLowerCase(); r = r.filter((x) => searchText(x).toLowerCase().includes(n)); }
    const c = cols.find((c) => c.key === sort);
    if (c?.sort) r = [...r].sort((a, b) => { const va = c.sort!(a), vb = c.sort!(b); if (va == null && vb == null) return 0; if (va == null) return 1; if (vb == null) return -1; return (va < vb ? -1 : va > vb ? 1 : 0) * (dir === "asc" ? 1 : -1); });
    return r;
  }, [rows, q, sort, dir, cols, searchText]);
  useEffect(() => setPage(0), [q, rows.length]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const view = filtered.slice(page * pageSize, page * pageSize + pageSize);
  const exportCsv = () => download(`${csvName ?? "export"}.csv`, toCSV(filtered.map((r) => Object.fromEntries(cols.filter((c) => c.csv || c.sort).map((c) => [c.label, c.csv ? c.csv(r) : c.sort!(r)])))));
  const allSel = selectable && view.length > 0 && view.every((r) => selected?.has(rowKey(r)));
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        {searchText && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm w-52" />}
        {filters}
        <div className="ml-auto flex items-center gap-2">{toolbar}{csvName && <Btn size="sm" onClick={exportCsv}>Export CSV</Btn>}</div>
      </div>
      <div className="overflow-x-auto border border-gray-200 rounded-lg bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 text-xs">
            <tr>
              {selectable && <th className="px-2 py-2 w-8"><input type="checkbox" checked={!!allSel} onChange={() => { const s = new Set(selected); view.forEach((r) => (allSel ? s.delete(rowKey(r)) : s.add(rowKey(r)))); onSelect?.(s); }} /></th>}
              {cols.map((c) => <th key={c.key} onClick={() => c.sort && (sort === c.key ? setDir(dir === "asc" ? "desc" : "asc") : (setSort(c.key), setDir("desc")))} className={cx("text-left font-medium px-3 py-2 whitespace-nowrap select-none", c.sort && "cursor-pointer hover:text-gray-900", c.className)}>{c.label}{sort === c.key ? (dir === "asc" ? " ▲" : " ▼") : ""}</th>)}
            </tr>
          </thead>
          <tbody>
            {view.map((r) => (
              <tr key={rowKey(r)} onClick={() => onRowClick?.(r)} className={cx("border-t border-gray-100", onRowClick && "cursor-pointer hover:bg-indigo-50/40")}>
                {selectable && <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={selected?.has(rowKey(r)) ?? false} onChange={() => { const s = new Set(selected); if (s.has(rowKey(r))) s.delete(rowKey(r)); else s.add(rowKey(r)); onSelect?.(s); }} /></td>}
                {cols.map((c) => <td key={c.key} className={cx("px-3 py-2 align-top", c.className)}>{c.render ? c.render(r) : String((c.sort?.(r) ?? "—"))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {!view.length && (empty ?? <Empty text="No matching records." />)}
      </div>
      <div className="flex items-center justify-between text-xs text-gray-500 mt-2">
        <span>{filtered.length} rows</span>
        {pages > 1 && <div className="flex items-center gap-2"><Btn size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</Btn><span>Page {page + 1} of {pages}</span><Btn size="sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</Btn></div>}
      </div>
    </div>
  );
}

// ---------- modal / drawer shells ----------
export function Modal({ title, onClose, children, footer, width = 640 }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; width?: number }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/30 flex items-start justify-center overflow-y-auto py-10 px-3" onMouseDown={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full" style={{ maxWidth: width }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b"><h2 className="font-semibold">{title}</h2><button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-xl leading-none">×</button></div>
        <div className="px-5 py-4 max-h-[70vh] overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-3 border-t flex justify-end gap-2 bg-gray-50 rounded-b-xl">{footer}</div>}
      </div>
    </div>
  );
}
export function Drawer({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 bg-black/20" onMouseDown={onClose}>
      <aside className="absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-xl flex flex-col" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b"><h2 className="font-semibold">{title}</h2><button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-xl">×</button></div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </aside>
    </div>
  );
}
export function Field({ label: l, required, children, hint, error }: { label: string; required?: boolean; children: React.ReactNode; hint?: string; error?: string }) {
  return <label className="block mb-3"><span className="block text-xs font-medium text-gray-600 mb-1">{l}{required && <span className="text-red-500"> *</span>}</span>{children}{hint && <span className="block text-[11px] text-gray-400 mt-0.5">{hint}</span>}{error && <span className="block text-[11px] text-red-600 mt-0.5">{error}</span>}</label>;
}
export const inputCls = "w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-200";

/**
 * Free-text input with suggestions: the user can type anything; matching existing values
 * appear below while typing and can be clicked (or picked with arrow keys + Enter).
 */
export function AutoInput({ value, onChange, suggestions, placeholder, autoFocus, onPick, showAllOnFocus }: { value: string; onChange: (v: string) => void; suggestions: string[]; placeholder?: string; autoFocus?: boolean; onPick?: (v: string) => void; showAllOnFocus?: boolean }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, []);
  const q = value.trim().toLowerCase();
  const list = useMemo(() => {
    const uniq = [...new Set(suggestions.filter(Boolean))];
    if (!q) return showAllOnFocus ? uniq.slice(0, 8) : [];
    const starts = uniq.filter((s) => s.toLowerCase().startsWith(q));
    const contains = uniq.filter((s) => !s.toLowerCase().startsWith(q) && s.toLowerCase().includes(q));
    return [...starts, ...contains].filter((s) => s.toLowerCase() !== q).slice(0, 8);
  }, [q, suggestions, showAllOnFocus]);
  const pick = (s: string) => { onChange(s); onPick?.(s); setOpen(false); setHi(-1); };
  return (
    <div className="relative" ref={ref}>
      <input className={inputCls} value={value} placeholder={placeholder} autoFocus={autoFocus} autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHi(-1); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !list.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter" && hi >= 0) { e.preventDefault(); pick(list[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }} />
      {open && list.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-y-auto text-sm">
          {list.map((s, i) => <button type="button" key={s} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} className={cx("block w-full text-left px-3 py-1.5", i === hi ? "bg-indigo-50" : "hover:bg-gray-50")}>{s}</button>)}
        </div>
      )}
    </div>
  );
}
