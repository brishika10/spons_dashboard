"use client";
import { useRouter } from "next/navigation";
import { useApp } from "./AppContext";
import { Btn } from "./ui";
import { addDays, type AttentionItem } from "@/lib/calc";

/** Action buttons for a Needs Attention item; "Create task" pre-fills title, link, owner and due = as-of + 2 days. */
export function FixButtons({ item: i, compact }: { item: AttentionItem; compact?: boolean }) {
  const { openModal, href, act, asOf, isLead, askAI } = useApp();
  const router = useRouter();
  const task = () => openModal({ type: "task", prefill: {
    title: i.type === "Stalled deal" ? `Unblock: ${i.headline}` : i.type === "Hot lead not followed up" ? `Book meeting: ${i.headline.split(" replied")[0]}` : i.type === "Qualified, no deal" ? `Open deal: ${i.headline.split(" is qualified")[0]}` : i.headline,
    linked_type: i.opportunity_id ? "deal" : i.brand_id ? "brand" : i.sponsor_campaign_id ? "campaign" : "", linked_id: i.opportunity_id ?? i.brand_id ?? i.sponsor_campaign_id ?? "",
    contact_id: i.contact_id ?? "", owner_id: i.owner_id ?? "", due_date: addDays(asOf, 2), priority: i.severity === "High" ? "High" : "Medium", source: "attention", description: i.evidence,
  } });
  const log = () => openModal({ type: "log", prefill: { brand_id: i.brand_id, contact_id: i.contact_id } });
  const b: React.ReactNode[] = [];
  switch (i.type) {
    case "Behind target": b.push(<Btn key="p" size="sm" onClick={() => router.push(href("/pipeline?stage=open&view=table"))}>View pipeline</Btn>, <Btn key="t" size="sm" onClick={task}>Create task</Btn>); if (!compact) b.push(<Btn key="ai" size="sm" variant="ghost" onClick={() => askAI("We are behind target. Which open deals should we push first and why?")}>✦ Ask AI</Btn>); break;
    case "Stalled deal": b.push(<Btn key="o" size="sm" onClick={() => router.push(href(`/deals/${i.opportunity_id}`))}>Open deal</Btn>, <Btn key="t" size="sm" onClick={task}>Create task</Btn>, <Btn key="l" size="sm" onClick={log}>Log interaction</Btn>); break;
    case "Hot lead not followed up": b.push(<Btn key="l" size="sm" variant="primary" onClick={log}>Log interaction</Btn>, <Btn key="t" size="sm" onClick={task}>Create task</Btn>); break;
    case "Qualified, no deal": b.push(<Btn key="o" size="sm" onClick={() => router.push(href(`/brands/${i.brand_id}`))}>Open brand</Btn>, <Btn key="t" size="sm" onClick={task}>Create task</Btn>); break;
    case "Overdue task": b.push(<Btn key="o" size="sm" onClick={() => openModal({ type: "task", task_id: i.task_id })}>Open task</Btn>, <Btn key="d" size="sm" onClick={() => act("update_task", { task_id: i.task_id, status: "Done" }, { toast: "Task done" })}>Mark done</Btn>); break;
    case "Follow-up overdue": b.push(<Btn key="l" size="sm" onClick={log}>Log interaction</Btn>); break;
    case "Weak campaign": b.push(<Btn key="o" size="sm" onClick={() => router.push(href(`/campaigns/${i.sponsor_campaign_id}`))}>Open campaign</Btn>, <Btn key="d" size="sm" onClick={() => openModal({ type: "campaign", sponsor_campaign_id: i.sponsor_campaign_id, tab: "decision" })}>Record decision</Btn>); break;
    case "Owner overloaded": b.push(<Btn key="v" size="sm" onClick={() => router.push(href(`/tasks?owner=${i.owner_id}`))}>View owner&apos;s work</Btn>); if (isLead) b.push(<Btn key="r" size="sm" onClick={() => openModal({ type: "reassign", owner_id: i.owner_id! })}>Reassign</Btn>); break;
    case "Do not contact": b.push(<Btn key="c" size="sm" onClick={() => router.push(href(`/brands/${i.brand_id}`))}>View contact</Btn>); break;
  }
  return <div className="flex flex-wrap gap-1.5">{compact ? b.slice(0, 2) : b}</div>;
}
