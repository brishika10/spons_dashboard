// Tools for the Growth Analyst chatbot. Read tools call the SAME calc layer the pages use.
// Write tools only return a DRAFT; nothing is saved until the user clicks Confirm in the UI.
import type { DB, User } from "./types";
import { snapshot, attentionItems, brandTimeline, taskBucket, trend, activityStats, type Snapshot, OPEN_STAGES, dateOf } from "./calc";

const pct = (x: number | null | undefined) => (x == null ? null : Math.round(x * 1000) / 10);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export class ToolCtx {
  cache = new Map<string, Snapshot>();
  constructor(public db: DB, public asOf: string, public user: User) {}
  snap(d?: string) {
    const date = validDate(d) ?? this.asOf;
    if (!this.cache.has(date)) this.cache.set(date, snapshot(this.db, date));
    return this.cache.get(date)!;
  }
  owner(q?: string | null) {
    if (!q) return null;
    const n = norm(q);
    if (["me", "my", "mine", "i"].includes(n)) return this.user.owner_id;
    return this.db.team.find((t) => norm(t.owner_id) === n || norm(t.owner_name) === n || norm(t.owner_name.split(" ")[0]) === n || norm(t.owner_name).includes(n))?.owner_id ?? undefined;
  }
  campaign(q?: string | null) {
    if (!q) return null;
    const n = norm(q);
    const c = this.db.campaigns.find((c) => norm(c.sponsor_campaign_id) === n || norm(c.campaign_name) === n) ?? this.db.campaigns.find((c) => norm(c.campaign_name).includes(n) || n.includes(norm(c.campaign_name))) ?? this.db.campaigns.find((c) => norm(c.channel) === n);
    return c?.sponsor_campaign_id ?? undefined;
  }
  brand(q?: string | null) {
    if (!q) return null;
    const n = norm(q);
    return (this.db.brands.find((b) => norm(b.brand_id) === n || norm(b.brand_name) === n) ?? this.db.brands.find((b) => norm(b.brand_name).includes(n)))?.brand_id ?? undefined;
  }
  deal(q?: string | null) {
    if (!q) return null;
    const n = norm(q);
    const o = this.db.opportunities.find((o) => norm(o.opportunity_id) === n || norm(o.opportunity_name) === n);
    if (o) return o.opportunity_id;
    const b = this.brand(q);
    return b ? this.db.opportunities.find((o) => o.brand_id === b)?.opportunity_id : undefined;
  }
  contact(q?: string | null, brand_id?: string | null) {
    if (!q) return null;
    const n = norm(q);
    const pool = this.db.contacts.filter((c) => !brand_id || c.brand_id === brand_id);
    return (pool.find((c) => norm(c.contact_id) === n || norm(c.contact_name) === n) ?? pool.find((c) => norm(c.contact_name).includes(n)))?.contact_id ?? undefined;
  }
}

function validDate(d?: unknown) {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  return d < "2025-01-15" ? "2025-01-15" : d > "2025-04-20" ? "2025-04-20" : d;
}
const notFound = (kind: string, q: unknown) => ({ error: `No ${kind} matches "${q}". Ask the user to clarify or use search_records.` });

// ---------------- tool definitions (OpenAI function-calling format) ----------------
const S = (props: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties: props, required, additionalProperties: false });
const asOfP = { as_of: { type: "string", description: "YYYY-MM-DD; omit to use the app's selected as-of date" } };

export const TOOL_DEFS = [
  { name: "get_kpis", description: "Overview KPIs vs target: qualified brands, confirmed partnerships, confirmed value, open pipeline, win rate, gap, required vs current pace, projection, days to fest.", parameters: S({ ...asOfP }) },
  { name: "get_funnel", description: "Brand funnel (distinct brands): researched, contacted, replied, meeting held, qualified, deal opened, proposal sent, confirmed, with conversion and biggest drop. Optional campaign/owner filter.", parameters: S({ ...asOfP, campaign: { type: "string" }, owner: { type: "string" } }) },
  { name: "get_breakdown", description: "Per campaign / owner / industry: brands reached, reply rate, meetings, deals, confirmed, finished, win rate, Rs won, open deals. Campaign rows also include flag + reason.", parameters: S({ ...asOfP, by: { type: "string", enum: ["campaign", "owner", "industry"] } }, ["by"]) },
  { name: "list_deals", description: "Deals with stage, proposed/confirmed value, owner, source campaign, days in stage, stalled flag, reverted flag.", parameters: S({ ...asOfP, stage: { type: "string", description: "prospecting|contacted|proposal_sent|negotiating|partner_confirmed|lost|withdrawn|open|finished" }, owner: { type: "string" }, campaign: { type: "string" }, industry: { type: "string" }, stalled_only: { type: "boolean" }, limit: { type: "number" } }) },
  { name: "get_deal", description: "Full detail of one deal: stage history, notes, tasks, activation, projected chance.", parameters: S({ ...asOfP, deal: { type: "string", description: "opportunity id, deal name or brand name" } }, ["deal"]) },
  { name: "list_brands", description: "Brands with latest qualification status, owner, last touch, deal stage/value, next contact date.", parameters: S({ ...asOfP, status: { type: "string" }, owner: { type: "string" }, industry: { type: "string" }, campaign: { type: "string" }, has_deal: { type: "boolean" }, no_touch_days: { type: "number" }, search: { type: "string" }, limit: { type: "number" } }) },
  { name: "get_brand_timeline", description: "All interactions, notes, qualification changes, deal changes and tasks for one brand, plus its contacts.", parameters: S({ ...asOfP, brand: { type: "string" } }, ["brand"]) },
  { name: "list_tasks", description: "Tasks with owner, due date, status, priority, linked record. Overdue/today are relative to the as-of date.", parameters: S({ owner: { type: "string" }, status: { type: "string", enum: ["open", "done", "all"] }, due: { type: "string", enum: ["overdue", "today", "this_week", "any"] }, linked: { type: "string", description: "brand/deal/campaign name or id" } }) },
  { name: "get_attention_items", description: "Ranked Needs Attention list (behind target, stalled deals, hot leads not followed up, qualified with no deal, overdue tasks/follow-ups, weak campaigns, overloaded owners, do-not-contact).", parameters: S({ ...asOfP, owner: { type: "string" }, type: { type: "string" } }) },
  { name: "get_campaign_flags", description: "Scale/Change/Stop(review)/Too early flags per campaign with the rule and numbers vs team averages, recorded decisions, and a precomputed weakest campaign + ranking (use it for weakest/strongest questions).", parameters: S({ ...asOfP }) },
  { name: "compare", description: "Compare KPIs between two dates (A and B), returning values and change.", parameters: S({ as_of_a: { type: "string" }, as_of_b: { type: "string" }, metric: { type: "string", description: "optional KPI name; omit for all" } }, ["as_of_a", "as_of_b"]) },
  { name: "get_trend", description: "Cumulative confirmed partnerships and value over time (weekly points), plus weekly outreach/replies/meetings and reply outcome mix.", parameters: S({ ...asOfP }) },
  { name: "search_records", description: "Find brands, contacts, deals, campaigns or team members by name. Use when a name is ambiguous.", parameters: S({ query: { type: "string" } }, ["query"]) },
  { name: "create_task", description: "DRAFT a task (not saved until the user clicks Confirm). Use real ids/names from earlier tool results.", parameters: S({ title: { type: "string" }, owner: { type: "string" }, due_date: { type: "string", description: "YYYY-MM-DD" }, priority: { type: "string", enum: ["High", "Medium", "Low"] }, linked_type: { type: "string", enum: ["brand", "deal", "campaign"] }, linked: { type: "string" }, contact: { type: "string" }, description: { type: "string" } }, ["title", "due_date"]) },
  { name: "log_interaction", description: "DRAFT an interaction log (not saved until Confirm).", parameters: S({ brand: { type: "string" }, contact: { type: "string" }, campaign: { type: "string" }, channel: { type: "string", enum: ["Call", "Email", "LinkedIn", "In person", "WhatsApp"] }, event_type: { type: "string", enum: ["outreach_sent", "replied", "meeting_booked", "meeting_held", "introduction_received", "web_inbound", "follow_up", "opt_out"] }, outcome: { type: "string", enum: ["positive", "neutral", "not_interested", "wrong_contact", "no_response", "scheduled", "attended", "do_not_contact", "sent"] }, notes: { type: "string" }, next_contact_date: { type: "string" }, next_action: { type: "string" } }, ["brand", "event_type", "outcome"]) },
  { name: "update_deal_stage", description: "DRAFT a deal stage/value change (not saved until Confirm).", parameters: S({ deal: { type: "string" }, stage: { type: "string", enum: ["prospecting", "contacted", "proposal_sent", "negotiating", "partner_confirmed", "lost", "withdrawn"] }, proposed_value_inr: { type: "number" }, confirmed_value_inr: { type: "number" }, note: { type: "string" } }, ["deal", "stage"]) },
  { name: "record_campaign_decision", description: "DRAFT a campaign decision (not saved until Confirm).", parameters: S({ campaign: { type: "string" }, decision: { type: "string", enum: ["Scale", "Change", "Stop", "Keep as is"] }, reason: { type: "string" }, set_stopped: { type: "boolean" } }, ["campaign", "decision", "reason"]) },
] as const;

export const WRITE_TOOLS = new Set(["create_task", "log_interaction", "update_deal_stage", "record_campaign_decision"]);

export interface Draft { kind: string; action: string; payload: Record<string, unknown>; display: Record<string, string>; warnings: string[] }

// ---------------- execution ----------------
export function runTool(ctx: ToolCtx, name: string, a: Record<string, unknown>): { result: unknown; evidence: string; draft?: Draft } {
  const s = ctx.snap(a.as_of as string | undefined);
  const ev = (what: string) => `${what}, as of ${s.asOf}`;
  const ownerArg = (k = "owner") => { const o = ctx.owner(a[k] as string); if (o === undefined) throw new Error(JSON.stringify(notFound("team member", a[k]))); return o; };
  const campArg = () => { const c = ctx.campaign(a.campaign as string); if (c === undefined) throw new Error(JSON.stringify(notFound("campaign", a.campaign))); return c; };

  switch (name) {
    case "get_kpis": {
      const k = s.kpis;
      const pace_explanation = k.partnership_gap === 0 ? "Goal reached." : k.required_pace_per_week == null
        ? `Fest has started; ${k.partnership_gap} partnerships short of goal.`
        : `Need ${k.partnership_gap} more confirmations in ${k.days_to_fest} day(s) until fest start = ${k.required_pace_per_week.toFixed(1)} per week required (gap / (days/7)). Actual pace over the last 14 days: ${k.confirmations_last_14_days} confirmations = ${k.current_pace_per_week.toFixed(1)} per week.`;
      return { result: { pace_explanation, ...k, win_rate_pct: pct(k.win_rate), partnerships_progress_pct: pct(k.partnerships_progress), qualified_progress_pct: pct(k.qualified_progress), team_reply_rate_pct: pct(k.team_reply_rate),
        formulas: { win_rate: "confirmed / (confirmed + lost + withdrawn)", required_pace: "gap / (days to fest start / 7)", current_pace: "confirmations in last 14 days / 2", projection: "confirmed + Σ open deals × source-campaign confirmation rate", avg_deal: "confirmed value / confirmed deals" },
        projection_detail: s.projectionRows.map((r) => ({ ...r, rate: Math.round(r.rate * 100) / 100 })) }, evidence: ev(`opportunity history (${s.deals.length} deals), brand qualification (${s.brands.length} brands), targets (${k.target_version})`) };
    }
    case "get_funnel": {
      const campaign = campArg(); const owner = ownerArg();
      return { result: { filter: { campaign, owner }, stages: s.funnel({ campaign: campaign ?? undefined, owner: owner ?? undefined }).map(({ brand_ids, ...f }) => ({ ...f, conversion_pct: pct(f.conversion), sample_brand_ids: brand_ids.slice(0, 5) })) }, evidence: ev(`${s.interactions.length} deduplicated interactions, qualification and deal history`) };
    }
    case "get_breakdown": {
      const by = a.by as string;
      const rows = by === "owner" ? s.ownerRows : by === "industry" ? s.industryRows : s.campaignRows.map(({ decisions, last_decision, ...r }) => ({ ...r, last_decision: last_decision ? `${last_decision.decision} (${dateOf(last_decision.decided_at)}): ${last_decision.reason}` : null, decisions_count: decisions.length }));
      return { result: { by, team_reply_rate_pct: pct(s.teamReplyRate), team_win_rate_pct: pct(s.teamWinRate), rows: rows.map((r: Record<string, unknown>) => ({ ...r, reply_rate_pct: pct(r.reply_rate as number), win_rate_pct: pct(r.win_rate as number) })),
        notes: by === "campaign" ? "Deals/confirmed/win rate use the deal's ORIGINATING campaign; reach/reply use interactions in that campaign. Spend per campaign is not in the data." : by === "owner" ? "Deal metrics use the deal owner (latest history row); brand metrics use brands.owner_id." : undefined }, evidence: ev(`breakdown by ${by}`) };
    }
    case "list_deals": {
      const owner = ownerArg(); const campaign = campArg();
      let ds = s.deals;
      const st = a.stage as string | undefined;
      if (st === "open") ds = ds.filter((d) => OPEN_STAGES.includes(d.stage)); else if (st === "finished") ds = ds.filter((d) => !OPEN_STAGES.includes(d.stage)); else if (st) ds = ds.filter((d) => d.stage === st);
      if (owner) ds = ds.filter((d) => d.owner_id === owner);
      if (campaign) ds = ds.filter((d) => d.sponsor_campaign_id === campaign);
      if (a.industry) ds = ds.filter((d) => norm(d.industry).includes(norm(String(a.industry))));
      if (a.stalled_only) ds = ds.filter((d) => d.stalled);
      const total = ds.length;
      const lim = Math.min(Number(a.limit ?? 40), 60);
      return { result: { count: total, total_proposed_inr: ds.reduce((x, d) => x + d.proposed, 0), total_confirmed_inr: ds.reduce((x, d) => x + d.confirmed, 0), stall_threshold_days: s.settings.stall_days,
        deals: ds.slice(0, lim).map((d) => ({ opportunity_id: d.opportunity_id, url: `/deals/${d.opportunity_id}`, brand: d.brand_name, brand_id: d.brand_id, stage: d.stage, proposed_inr: d.proposed, confirmed_inr: d.confirmed, owner: d.owner_name, campaign: d.campaign_name, support_type: d.support_type, days_in_stage: d.days_in_stage, stalled: d.stalled, reverted: d.reverted, last_change: dateOf(d.last_change) })), truncated: total > lim }, evidence: ev(`opportunity history, ${total} matching deals`) };
    }
    case "get_deal": {
      const id = ctx.deal(a.deal as string); if (!id) return { result: notFound("deal", a.deal), evidence: "" };
      const d = s.deals.find((x) => x.opportunity_id === id);
      if (!d) return { result: { error: `Deal ${id} did not exist yet on ${s.asOf}.` }, evidence: ev("opportunity records") };
      const c = s.campaignRows.find((r) => r.sponsor_campaign_id === d.sponsor_campaign_id);
      const pr = s.projectionRows.find((p) => p.opportunity_id === id);
      return { result: { ...d, history: d.history.map((h) => ({ date: h.effective_at, stage: h.stage, proposed: h.proposed_value_inr, confirmed: h.confirmed_value_inr, owner: s.teamName(h.owner_id), source: h.source, note: h.note })), url: `/deals/${id}`,
        campaign_confirmation_rate_pct: pct(c?.win_rate), projected_chance_pct: pr ? pct(pr.rate) : null, projected_chance_low_data: pr?.low_data,
        notes: s.db.dealNotes.filter((n) => n.opportunity_id === id), tasks: s.db.tasks.filter((t) => t.linked_type === "deal" && t.linked_id === id),
        activation: s.activations.find((x) => x.opportunity_id === id) ?? null, activation_caveat: "An activation is an association only, not proof of extra attendance." }, evidence: ev(`opportunity history for ${d.opportunity_name}`) };
    }
    case "list_brands": {
      const owner = ownerArg(); const campaign = campArg();
      let bs = s.brandRows;
      if (a.status) bs = bs.filter((b) => (a.status === "do_not_contact" ? b.do_not_contact : b.status === a.status));
      if (owner) bs = bs.filter((b) => b.owner_id === owner);
      if (a.industry) bs = bs.filter((b) => norm(b.industry).includes(norm(String(a.industry))));
      if (campaign) { const touched = new Set(s.interactions.filter((i) => i.sponsor_campaign_id === campaign).map((i) => i.brand_id)); bs = bs.filter((b) => touched.has(b.brand_id)); }
      if (a.has_deal != null) bs = bs.filter((b) => !!b.deal_id === !!a.has_deal);
      if (a.no_touch_days) bs = bs.filter((b) => b.days_since_touch == null || b.days_since_touch >= Number(a.no_touch_days));
      if (a.search) bs = bs.filter((b) => norm(b.brand_name).includes(norm(String(a.search))));
      const lim = Math.min(Number(a.limit ?? 40), 60);
      return { result: { count: bs.length, brands: bs.slice(0, lim).map((b) => ({ ...b, url: `/brands/${b.brand_id}` })), truncated: bs.length > lim }, evidence: ev(`brands + latest qualification, ${bs.length} matching`) };
    }
    case "get_brand_timeline": {
      const id = ctx.brand(a.brand as string); if (!id) return { result: notFound("brand", a.brand), evidence: "" };
      const b = s.brandRows.find((x) => x.brand_id === id);
      const tl = brandTimeline(s, id);
      const contacts = s.db.contacts.filter((c) => c.brand_id === id).map((c) => ({ contact_id: c.contact_id, name: c.contact_name, job_title: c.job_title, phone: c.phone ?? null, email: c.email ?? null, linkedin: c.linkedin ?? null, other_details: c.other_details ?? null, opted_out: s.optedOut.has(c.contact_id) || !!c.do_not_contact }));
      return { result: { brand: b, url: `/brands/${id}`, contacts, timeline: tl.slice(0, 60).map((e) => ({ at: e.at, type: e.kind, title: e.title, detail: e.detail, contact: s.db.contacts.find((c) => c.contact_id === e.contact_id)?.contact_name, outcome: e.outcome, source: e.source, extra: e.extra })) }, evidence: ev(`timeline for ${b?.brand_name ?? id} (${tl.length} events)`) };
    }
    case "list_tasks": {
      const owner = ownerArg();
      let ts = s.db.tasks;
      if (owner) ts = ts.filter((t) => t.owner_id === owner);
      const status = (a.status as string) ?? "open";
      if (status === "open") ts = ts.filter((t) => t.status !== "Done"); else if (status === "done") ts = ts.filter((t) => t.status === "Done");
      const due = a.due as string;
      if (due === "overdue") ts = ts.filter((t) => taskBucket(t, s.asOf) === "Overdue"); else if (due === "today") ts = ts.filter((t) => taskBucket(t, s.asOf) === "Today"); else if (due === "this_week") ts = ts.filter((t) => ["Today", "This week"].includes(taskBucket(t, s.asOf)));
      if (a.linked) { const q = String(a.linked); const ids = [ctx.brand(q), ctx.deal(q), ctx.campaign(q)].filter(Boolean); ts = ts.filter((t) => ids.includes(t.linked_id ?? "")); }
      return { result: { count: ts.length, tasks: ts.map((t) => ({ ...t, owner: s.teamName(t.owner_id), bucket: taskBucket(t, s.asOf) })) }, evidence: `tasks table (${s.db.tasks.length} tasks total), buckets relative to ${s.asOf}` };
    }
    case "get_attention_items": {
      const owner = ownerArg();
      let items = attentionItems(s);
      if (owner) items = items.filter((i) => i.owner_id === owner);
      if (a.type) items = items.filter((i) => norm(i.type).includes(norm(String(a.type))));
      const counts: Record<string, number> = {}; items.forEach((i) => (counts[i.type] = (counts[i.type] ?? 0) + 1));
      return { result: { count: items.length, counts_by_type: counts, items: items.slice(0, 30).map((i) => ({ ...i, owner: i.owner_id ? s.teamName(i.owner_id) : "Team" })), thresholds: s.settings }, evidence: ev(`Needs Attention rules, ${items.length} items`) };
    }
    case "get_campaign_flags": {
      // Deterministic ranking so "weakest/strongest" never depends on the model's reading of the table.
      const sev: Record<string, number> = { "Stop (review)": 0, Change: 1, "Too early": 2, "No flag": 3, Scale: 4 };
      const ranked = [...s.campaignRows].sort((a, b) => sev[a.flag] - sev[b.flag] || (a.confirmed === 0 && b.confirmed === 0 ? b.deals_opened - a.deals_opened : (a.win_rate ?? 1) - (b.win_rate ?? 1)) || (a.reply_rate ?? 0) - (b.reply_rate ?? 0));
      const best = [...s.campaignRows].sort((a, b) => b.rs_won - a.rs_won || (b.win_rate ?? 0) - (a.win_rate ?? 0));
      const w = ranked[0];
      return { result: {
        weakest: { campaign: w.campaign_name, url: `/campaigns/${w.sponsor_campaign_id}`, why: `${w.flag}: ${w.flag_reason} Reply rate ${pct(w.reply_rate)}% vs team ${pct(s.teamReplyRate)}%.`, ranking_rule: "Stop flags first; among 0-win campaigns the one with the most deals opened; then lowest win rate, then lowest reply rate." },
        weakest_to_strongest: ranked.map((c) => c.campaign_name), strongest_by_rs_won: best[0].campaign_name,
        team_reply_rate_pct: pct(s.teamReplyRate), team_win_rate_pct: pct(s.teamWinRate), min_deals: s.settings.min_finished_deals,
        rules: "Check order: Too early (< min deals opened) → Stop (review) (≥ min deals opened and 0 won, or reply rate < 0.5× team) → Change (reply ≥ team, win < team) → Scale (≥ min finished and win ≥ team). Flags are suggestions; a person decides.",
        campaigns: s.campaignRows.map((c) => ({ campaign: c.campaign_name, id: c.sponsor_campaign_id, url: `/campaigns/${c.sponsor_campaign_id}`, owner: c.owner_name, status: c.status, flag: c.flag, reason: c.flag_reason, brands_reached: c.brands_reached, reply_rate_pct: pct(c.reply_rate), deals_opened: c.deals_opened, confirmed: c.confirmed, finished: c.finished, open: c.open, win_rate_pct: pct(c.win_rate), rs_won: c.rs_won, confirmed_per_10_reached: c.confirmed_per_10_reached == null ? null : Math.round(c.confirmed_per_10_reached * 100) / 100, decisions: c.decisions.map((d) => `${d.decision} on ${dateOf(d.decided_at)} by ${s.db.users.find((u) => u.user_id === d.decided_by)?.name ?? d.decided_by}: ${d.reason}`) })) }, evidence: ev("campaign flags from interactions + originating-campaign deals") };
    }
    case "compare": {
      const A = ctx.snap(a.as_of_a as string).kpis, B = ctx.snap(a.as_of_b as string).kpis;
      const keys = ["qualified_brands", "confirmed_partnerships", "confirmed_value_inr", "open_deals", "open_value_inr", "lost", "withdrawn", "finished_deals", "win_rate", "partnerships_goal", "qualified_goal", "partnership_gap", "stalled_deals", "projected_confirmations", "negotiating"] as const;
      const sel = a.metric ? keys.filter((k) => norm(k).includes(norm(String(a.metric)))) : keys;
      return { result: { a: A.as_of, b: B.as_of, metrics: (sel.length ? sel : keys).map((k) => ({ metric: k, a: A[k], b: B[k], change: typeof A[k] === "number" && typeof B[k] === "number" ? Math.round(((B[k] as number) - (A[k] as number)) * 1000) / 1000 : null })) }, evidence: `KPI snapshots as of ${A.as_of} and ${B.as_of}` };
    }
    case "get_trend": {
      const t = trend(s.db, s.asOf).filter((_, i, arr) => i % 7 === 0 || i === arr.length - 1);
      const act = activityStats(s);
      return { result: { cumulative: t, weekly_activity: act.weekly, reply_outcomes: act.outcomes, opt_outs: act.optOuts }, evidence: ev("opportunity history (daily replay) and interactions") };
    }
    case "search_records": {
      const n = norm(String(a.query ?? ""));
      if (!n) return { result: { error: "Empty query" }, evidence: "" };
      return { result: {
        brands: s.db.brands.filter((b) => norm(b.brand_name).includes(n)).slice(0, 10).map((b) => ({ id: b.brand_id, name: b.brand_name, url: `/brands/${b.brand_id}` })),
        contacts: s.db.contacts.filter((c) => norm(c.contact_name).includes(n)).slice(0, 10).map((c) => ({ id: c.contact_id, name: c.contact_name, brand: s.db.brands.find((b) => b.brand_id === c.brand_id)?.brand_name })),
        deals: s.db.opportunities.filter((o) => norm(o.opportunity_name).includes(n)).slice(0, 10).map((o) => ({ id: o.opportunity_id, name: o.opportunity_name, url: `/deals/${o.opportunity_id}` })),
        campaigns: s.db.campaigns.filter((c) => norm(c.campaign_name).includes(n) || norm(c.channel).includes(n)).map((c) => ({ id: c.sponsor_campaign_id, name: c.campaign_name, url: `/campaigns/${c.sponsor_campaign_id}` })),
        team: s.db.team.filter((t) => norm(t.owner_name).includes(n)),
      }, evidence: "name search across brands, contacts, deals, campaigns, team" };
    }

    // ---------------- drafts ----------------
    case "create_task": {
      const warnings: string[] = [];
      let owner = ctx.owner(a.owner as string) ?? ctx.user.owner_id;
      if (a.owner && ctx.owner(a.owner as string) === undefined) warnings.push(`Unknown owner "${a.owner}".`);
      if (ctx.user.role !== "lead" && owner !== ctx.user.owner_id) { warnings.push("Members can only assign tasks to themselves; owner set to you."); owner = ctx.user.owner_id; }
      if (!owner) warnings.push("Pick an owner before confirming.");
      let linked_type = (a.linked_type as string) ?? null; let linked_id: string | null = null;
      if (a.linked) {
        const q = String(a.linked);
        if (linked_type === "deal" || (!linked_type && ctx.deal(q) && !ctx.brand(q))) { linked_id = ctx.deal(q) ?? null; linked_type = "deal"; }
        else if (linked_type === "campaign" || (!linked_type && ctx.campaign(q))) { linked_id = ctx.campaign(q) ?? null; linked_type = "campaign"; }
        else { linked_id = ctx.brand(q) ?? null; linked_type = "brand"; }
        if (!linked_id) warnings.push(`Could not match linked record "${q}".`);
      }
      const brandForContact = linked_type === "brand" ? linked_id : linked_type === "deal" ? s.db.opportunities.find((o) => o.opportunity_id === linked_id)?.brand_id : null;
      const contact_id = a.contact ? ctx.contact(a.contact as string, brandForContact) ?? null : null;
      const due = validDate(a.due_date) ?? null;
      if (!due) warnings.push("Due date missing or invalid.");
      const payload = { title: a.title, description: a.description ?? null, owner_id: owner, due_date: due, priority: a.priority ?? "Medium", linked_type: linked_id ? linked_type : null, linked_id, contact_id, source: "ai", status: "To do" };
      return { result: { status: "DRAFT shown to user as an action card. NOT saved. Tell the user to review and click Confirm.", draft: payload, warnings }, evidence: "", draft: { kind: "Task", action: "create_task", payload, warnings,
        display: { Title: String(a.title), Owner: owner ? s.teamName(owner) : "—", Due: due ?? "—", Priority: String(payload.priority), Linked: linked_id ? `${linked_type}: ${linked_type === "deal" ? s.db.opportunities.find((o) => o.opportunity_id === linked_id)?.opportunity_name : linked_type === "campaign" ? s.db.campaigns.find((c) => c.sponsor_campaign_id === linked_id)?.campaign_name : s.db.brands.find((b) => b.brand_id === linked_id)?.brand_name}` : "—", ...(a.description ? { Description: String(a.description) } : {}) } } };
    }
    case "log_interaction": {
      const warnings: string[] = [];
      const brand_id = ctx.brand(a.brand as string); if (!brand_id) return { result: notFound("brand", a.brand), evidence: "" };
      const contact_id = ctx.contact(a.contact as string, brand_id) ?? s.db.contacts.find((c) => c.brand_id === brand_id)?.contact_id ?? null;
      if (!a.contact) warnings.push("No contact given; defaulted to the brand's first contact.");
      const camp = ctx.campaign(a.campaign as string) ?? s.lastIntByBrand.get(brand_id)?.sponsor_campaign_id ?? s.db.campaigns[0].sponsor_campaign_id;
      const follow = !!a.next_contact_date;
      const payload = { brand_id, contact_id, sponsor_campaign_id: camp, channel: a.channel ?? "Call", event_type: a.event_type, outcome: a.outcome, notes: a.notes ?? null, follow_up_needed: follow, next_contact_date: validDate(a.next_contact_date), next_action: a.next_action ?? (follow ? "Call back" : null), create_task: follow, logged_by: ctx.user.owner_id };
      if (!ctx.user.owner_id) warnings.push("Lead account has no team owner id; interaction will be logged without an owner.");
      return { result: { status: "DRAFT shown as action card; NOT saved until Confirm.", draft: payload, warnings }, evidence: "", draft: { kind: "Interaction", action: "log_interaction", payload, warnings,
        display: { Brand: s.db.brands.find((b) => b.brand_id === brand_id)!.brand_name, Contact: s.db.contacts.find((c) => c.contact_id === contact_id)?.contact_name ?? "—", Campaign: s.db.campaigns.find((c) => c.sponsor_campaign_id === camp)?.campaign_name ?? "—", Type: String(a.event_type), Outcome: String(a.outcome), Channel: String(payload.channel), ...(a.notes ? { Notes: String(a.notes) } : {}), ...(follow ? { "Next contact": String(payload.next_contact_date), "Next action": String(payload.next_action) } : {}) } } };
    }
    case "update_deal_stage": {
      const id = ctx.deal(a.deal as string); if (!id) return { result: notFound("deal", a.deal), evidence: "" };
      const d = s.deals.find((x) => x.opportunity_id === id);
      if (!d) return { result: { error: "Deal not present at this as-of date" }, evidence: "" };
      const warnings: string[] = [];
      if (ctx.user.role !== "lead" && d.owner_id !== ctx.user.owner_id) warnings.push(`This deal belongs to ${d.owner_name}; only they or the lead can change it. Confirm will fail.`);
      const proposed = a.proposed_value_inr ?? d.proposed;
      const confirmed = a.stage === "partner_confirmed" ? a.confirmed_value_inr ?? proposed : 0;
      const payload = { opportunity_id: id, stage: a.stage, proposed_value_inr: proposed, confirmed_value_inr: confirmed, note: a.note ?? null };
      return { result: { status: "DRAFT shown as action card; NOT saved until Confirm.", draft: payload, warnings }, evidence: "", draft: { kind: "Deal stage change", action: "update_deal", payload, warnings,
        display: { Deal: d.opportunity_name, From: d.stage, To: String(a.stage), Proposed: `Rs ${Number(proposed).toLocaleString("en-IN")}`, ...(a.stage === "partner_confirmed" ? { Confirmed: `Rs ${Number(confirmed).toLocaleString("en-IN")}` } : {}), ...(a.note ? { Note: String(a.note) } : {}) } } };
    }
    case "record_campaign_decision": {
      const id = ctx.campaign(a.campaign as string); if (!id) return { result: notFound("campaign", a.campaign), evidence: "" };
      const c = s.campaignRows.find((r) => r.sponsor_campaign_id === id)!;
      const warnings: string[] = [];
      if (ctx.user.role !== "lead" && c.owner_id !== ctx.user.owner_id) warnings.push(`Campaign owned by ${c.owner_name}; only they or the lead can record decisions. Confirm will fail.`);
      const payload = { sponsor_campaign_id: id, decision: a.decision, reason: a.reason, flag_at_time: c.flag, set_stopped: !!a.set_stopped };
      return { result: { status: "DRAFT shown as action card; NOT saved until Confirm.", draft: payload, warnings }, evidence: "", draft: { kind: "Campaign decision", action: "record_decision", payload, warnings,
        display: { Campaign: c.campaign_name, "Current flag": c.flag, Decision: String(a.decision), Reason: String(a.reason), ...(a.decision === "Stop" ? { "Set status Stopped": a.set_stopped ? "Yes" : "No" } : {}) } } };
    }
  }
  return { result: { error: `Unknown tool ${name}` }, evidence: "" };
}
