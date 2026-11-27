// ONE calculation layer (spec section 15). Pages and the chatbot both call these functions,
// so every number in the app and in chat answers comes from the same code.
import type { DB, OppHistory, Interaction, Task, Brand, Opportunity, Contact } from "./types";

export const OPEN_STAGES = ["prospecting", "contacted", "proposal_sent", "negotiating"];
export const STAGES = ["prospecting", "contacted", "proposal_sent", "negotiating", "partner_confirmed", "lost", "withdrawn"];
export const STAGE_RANK: Record<string, number> = { prospecting: 0, contacted: 1, proposal_sent: 2, negotiating: 3, partner_confirmed: 4 };
const REPLY_TYPES = ["replied", "web_inbound"];
const CONTACT_TYPES = ["outreach_sent", "introduction_received", "web_inbound"];

// ---------- date helpers (all IST) ----------
export const endOf = (d: string) => `${d}T23:59:59+05:30`;
export const dateOf = (ts: string) => ts.slice(0, 10);
const dnum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
export const daysBetween = (a: string, b: string) => Math.round(dnum(dateOf(b)) - dnum(dateOf(a)));
export const addDays = (d: string, n: number) => new Date((dnum(d) + n) * 864e5).toISOString().slice(0, 10);
const sortBy = <T,>(arr: T[], f: (x: T) => string) => [...arr].sort((a, b) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0));
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const rate = (n: number, d: number) => (d ? n / d : null);

// ---------- snapshot ----------
export interface Deal {
  opportunity_id: string; opportunity_name: string; brand_id: string; brand_name: string; industry: string;
  primary_contact_id: string | null; sponsor_campaign_id: string; campaign_name: string; support_type: string; created_at: string;
  stage: string; proposed: number; confirmed: number; owner_id: string; owner_name: string;
  last_change: string; days_in_stage: number; stalled: boolean; ever_confirmed: boolean; reverted: boolean;
  first_confirmed_at: string | null; stage_dates: Record<string, string>; history: OppHistory[];
}

export type Snapshot = ReturnType<typeof snapshot>;

export function snapshot(db: DB, asOf: string) {
  const end = endOf(asOf);
  const S = db.settings;
  const teamName = (id: string | null | undefined) => db.team.find((t) => t.owner_id === id)?.owner_name ?? (id || "Unassigned");
  const brandsAll = new Map(db.brands.map((b) => [b.brand_id, b]));
  const campName = new Map(db.campaigns.map((c) => [c.sponsor_campaign_id, c.campaign_name]));

  const brands = db.brands.filter((b) => b.created_at <= end);
  const contacts = db.contacts.filter((c) => c.created_at <= end);
  const interactions = sortBy(db.interactions.filter((i) => i.occurred_at <= end), (i) => i.occurred_at);
  const activations = db.activations.filter((a) => a.linked_at <= end);

  // latest qualification per brand
  const qual = new Map<string, (typeof db.qualification)[number]>();
  for (const q of sortBy(db.qualification.filter((q) => q.effective_at <= end), (q) => q.effective_at + q.history_id)) qual.set(q.brand_id, q);
  const statusOf = (brand_id: string) => qual.get(brand_id)?.qualification_status ?? "unreviewed";

  // opt-outs
  const optedOut = new Set(interactions.filter((i) => i.event_type === "opt_out" || i.outcome === "do_not_contact").map((i) => i.contact_id));

  // deals
  const histBy = new Map<string, OppHistory[]>();
  for (const h of sortBy(db.oppHistory.filter((h) => h.effective_at <= end), (h) => h.effective_at + h.history_id)) {
    if (!histBy.has(h.opportunity_id)) histBy.set(h.opportunity_id, []);
    histBy.get(h.opportunity_id)!.push(h);
  }
  const deals: Deal[] = [];
  for (const o of db.opportunities.filter((o) => o.created_at <= end)) {
    const hist = histBy.get(o.opportunity_id) ?? [];
    const last = hist[hist.length - 1];
    const stage = last?.stage ?? "prospecting";
    const stage_dates: Record<string, string> = {};
    for (const h of hist) if (!stage_dates[h.stage]) stage_dates[h.stage] = h.effective_at;
    const firstConf = hist.find((h) => h.stage === "partner_confirmed")?.effective_at ?? null;
    const lastChange = last?.effective_at ?? o.created_at;
    const days = daysBetween(lastChange, end);
    const b = brandsAll.get(o.brand_id);
    const owner = last?.owner_id ?? b?.owner_id ?? "";
    deals.push({
      opportunity_id: o.opportunity_id, opportunity_name: o.opportunity_name, brand_id: o.brand_id, brand_name: b?.brand_name ?? o.brand_name ?? o.brand_id,
      industry: b?.industry ?? "", primary_contact_id: o.primary_contact_id, sponsor_campaign_id: o.sponsor_campaign_id,
      campaign_name: campName.get(o.sponsor_campaign_id) ?? o.sponsor_campaign_id, support_type: o.support_type, created_at: o.created_at,
      stage, proposed: Number(last?.proposed_value_inr ?? 0), confirmed: stage === "partner_confirmed" ? Number(last?.confirmed_value_inr ?? 0) : 0,
      owner_id: owner, owner_name: teamName(owner), last_change: lastChange, days_in_stage: days,
      stalled: OPEN_STAGES.includes(stage) && days > S.stall_days, ever_confirmed: !!firstConf,
      reverted: !!firstConf && stage !== "partner_confirmed", first_confirmed_at: firstConf, stage_dates, history: hist,
    });
  }
  const isOpen = (d: Deal) => OPEN_STAGES.includes(d.stage);
  const confirmed = deals.filter((d) => d.stage === "partner_confirmed");
  const lost = deals.filter((d) => d.stage === "lost");
  const withdrawn = deals.filter((d) => d.stage === "withdrawn");
  const open = deals.filter(isOpen);
  const finished = confirmed.length + lost.length + withdrawn.length;
  const confirmedValue = confirmed.reduce((s, d) => s + d.confirmed, 0);

  // target
  const target = sortBy(db.targets.filter((t) => t.effective_at <= end), (t) => t.effective_at).pop() ?? sortBy(db.targets, (t) => t.effective_at)[0];
  const qualifiedBrands = brands.filter((b) => statusOf(b.brand_id) === "qualified");

  // median days to confirm (deals whose first confirmation is <= as-of)
  const daysToConfirm = deals.filter((d) => d.first_confirmed_at).map((d) => daysBetween(d.history[0].effective_at, d.first_confirmed_at!));
  const medianDaysToConfirm = median(daysToConfirm);

  // pace
  const festStart = dateOf(db.event.event_starts_at);
  const daysToFest = daysBetween(end, db.event.event_starts_at);
  const gap = Math.max(0, target.confirmed_partnerships_goal - confirmed.length);
  const windowStart = endOf(addDays(asOf, -14));
  const confirmationEvents: { opportunity_id: string; at: string }[] = [];
  for (const [id, hist] of histBy) {
    for (let k = 0; k < hist.length; k++) if (hist[k].stage === "partner_confirmed" && (k === 0 || hist[k - 1].stage !== "partner_confirmed")) confirmationEvents.push({ opportunity_id: id, at: hist[k].effective_at });
  }
  const recentConfirmations = confirmationEvents.filter((e) => e.at > windowStart && e.at <= end).length;
  const currentPace = recentConfirmations / 2;
  const weeksToFest = daysToFest > 0 ? daysToFest / 7 : 0;
  const requiredPace = gap === 0 ? 0 : weeksToFest > 0 ? gap / weeksToFest : null; // null = fest already started
  const lastConfirmation = sortBy(confirmationEvents.filter((e) => e.at <= end), (e) => e.at).pop()?.at ?? null;

  const teamWinRate = rate(confirmed.length, finished);

  // ----- campaign breakdown -----
  const reachedAll = new Set(interactions.map((i) => i.brand_id));
  const repliedAll = new Set(interactions.filter((i) => REPLY_TYPES.includes(i.event_type)).map((i) => i.brand_id));
  const teamReplyRate = rate(repliedAll.size, reachedAll.size);
  const campaignRows = db.campaigns.map((c) => {
    const ints = interactions.filter((i) => i.sponsor_campaign_id === c.sponsor_campaign_id);
    const reached = new Set(ints.map((i) => i.brand_id));
    const replied = new Set(ints.filter((i) => REPLY_TYPES.includes(i.event_type)).map((i) => i.brand_id));
    const meetings = new Set(ints.filter((i) => i.event_type === "meeting_held").map((i) => i.brand_id));
    const cd = deals.filter((d) => d.sponsor_campaign_id === c.sponsor_campaign_id);
    const cConf = cd.filter((d) => d.stage === "partner_confirmed");
    const cFin = cd.filter((d) => ["partner_confirmed", "lost", "withdrawn"].includes(d.stage));
    const cOpen = cd.filter(isOpen);
    const replyRate = rate(replied.size, reached.size);
    const winRate = rate(cConf.length, cFin.length);
    const status = db.campaignStatus.find((s) => s.sponsor_campaign_id === c.sponsor_campaign_id)?.status ?? "Active";
    const decisions = sortBy(db.decisions.filter((d) => d.sponsor_campaign_id === c.sponsor_campaign_id), (d) => d.decided_at).reverse();
    const row = {
      sponsor_campaign_id: c.sponsor_campaign_id, campaign_name: c.campaign_name, channel: c.channel, owner_id: c.owner_id, owner_name: teamName(c.owner_id),
      planned_start_at: c.planned_start_at, planned_end_at: c.planned_end_at, status,
      brands_reached: reached.size, brands_replied: replied.size, reply_rate: replyRate, meetings_held: meetings.size,
      outreach_sent: ints.filter((i) => i.event_type === "outreach_sent").length,
      deals_opened: cd.length, confirmed: cConf.length, finished: cFin.length, lost: cFin.length - cConf.length, open: cOpen.length,
      open_value: cOpen.reduce((s, d) => s + d.proposed, 0), win_rate: winRate, rs_won: cConf.reduce((s, d) => s + d.confirmed, 0),
      confirmed_per_10_reached: reached.size ? (cConf.length / reached.size) * 10 : null,
      flag: "" as string, flag_reason: "" as string, last_decision: decisions[0] ?? null, decisions,
    };
    // 15.7 flags; check order: Too early, Stop, Change, Scale
    const m = S.min_finished_deals;
    const pct = (x: number | null) => (x == null ? "n/a" : `${Math.round(x * 100)}%`);
    // Deviation from spec 15.7 (documented in README): "Too early" and "Stop" use deals OPENED, not finished,
    // because most deals are still open; judging only finished deals hid a campaign with 12 deals and 0 wins.
    const lowReply = replyRate != null && teamReplyRate != null && replyRate < 0.5 * teamReplyRate;
    if (cd.length < m && !lowReply) {
      row.flag = "Too early"; row.flag_reason = `Only ${cd.length} deals opened (needs ${m}+ to judge).`;
    } else if ((cd.length >= m && cConf.length === 0) || lowReply) {
      row.flag = "Stop (review)";
      row.flag_reason = cConf.length === 0 && cd.length >= m
        ? `${cd.length} deals opened, 0 won (${cFin.length} finished, ${cOpen.length} still open); team win rate ${pct(teamWinRate)}.`
        : `Reply rate ${pct(replyRate)} is under half the team average ${pct(teamReplyRate)}.`;
    } else if (replyRate != null && teamReplyRate != null && winRate != null && teamWinRate != null && replyRate >= teamReplyRate && winRate < teamWinRate) {
      row.flag = "Change"; row.flag_reason = `Reply rate ${pct(replyRate)} ≥ team ${pct(teamReplyRate)}, but win rate ${pct(winRate)} < team ${pct(teamWinRate)}.`;
    } else if (cFin.length >= m && winRate != null && teamWinRate != null && winRate >= teamWinRate) {
      row.flag = "Scale"; row.flag_reason = `${cFin.length} finished deals, win rate ${pct(winRate)} ≥ team ${pct(teamWinRate)}.`;
    } else { row.flag = "No flag"; row.flag_reason = "No rule matched."; }
    return row;
  });

  // ----- projection (15.6) -----
  const campRate = new Map(campaignRows.map((c) => [c.sponsor_campaign_id, c]));
  let projectedAdd = 0; let lowData = false;
  const projectionRows = open.map((d) => {
    const c = campRate.get(d.sponsor_campaign_id);
    // Deviation from spec 15.6: low-data campaigns use their own confirmed / deals opened (not the team win rate,
    // which projected 43 partnerships from campaigns that have never won). Team rate only if <min deals opened.
    let r = teamWinRate ?? 0; let low = true;
    if (c && c.finished >= S.min_finished_deals && c.win_rate != null) { r = c.win_rate; low = false; }
    else if (c && c.deals_opened >= S.min_finished_deals) { r = c.confirmed / c.deals_opened; lowData = true; }
    else lowData = true;
    projectedAdd += r;
    return { opportunity_id: d.opportunity_id, brand_name: d.brand_name, campaign_name: d.campaign_name, rate: r, low_data: low, stage: d.stage, proposed: d.proposed };
  });
  const projected = confirmed.length + projectedAdd;

  // ----- funnel -----
  function funnel(opts: { campaign?: string; owner?: string } = {}) {
    let bset = brands;
    if (opts.owner) bset = bset.filter((b) => b.owner_id === opts.owner);
    let ints = interactions; let ds = deals;
    if (opts.campaign) {
      ints = ints.filter((i) => i.sponsor_campaign_id === opts.campaign);
      ds = ds.filter((d) => d.sponsor_campaign_id === opts.campaign);
      const touched = new Set([...ints.map((i) => i.brand_id), ...ds.map((d) => d.brand_id),
        ...[...qual.values()].filter((q) => q.sponsor_campaign_id === opts.campaign).map((q) => q.brand_id)]);
      bset = bset.filter((b) => touched.has(b.brand_id));
    }
    const ids = new Set(bset.map((b) => b.brand_id));
    const has = (pred: (i: Interaction) => boolean) => new Set(ints.filter((i) => ids.has(i.brand_id) && pred(i)).map((i) => i.brand_id));
    const qualSet = new Set([...ids].filter((id) => { const q = qual.get(id); return q?.qualification_status === "qualified" && (!opts.campaign || q.sponsor_campaign_id === opts.campaign); }));
    const dsIn = ds.filter((d) => ids.has(d.brand_id));
    const stages = [
      { key: "researched", label: "Researched", brands: ids },
      { key: "contacted", label: "Contacted", brands: has((i) => CONTACT_TYPES.includes(i.event_type)) },
      { key: "replied", label: "Replied", brands: has((i) => REPLY_TYPES.includes(i.event_type)) },
      { key: "meeting", label: "Meeting held", brands: has((i) => i.event_type === "meeting_held") },
      { key: "qualified", label: "Qualified", brands: qualSet },
      { key: "deal", label: "Deal opened", brands: new Set(dsIn.map((d) => d.brand_id)) },
      { key: "proposal", label: "Proposal sent", brands: new Set(dsIn.filter((d) => d.history.some((h) => (STAGE_RANK[h.stage] ?? -1) >= 2)).map((d) => d.brand_id)) },
      { key: "confirmed", label: "Confirmed", brands: new Set(dsIn.filter((d) => d.stage === "partner_confirmed").map((d) => d.brand_id)) },
    ];
    const out = stages.map((s, k) => {
      const prev = k ? stages[k - 1].brands.size : null;
      return { key: s.key, label: s.label, count: s.brands.size, brand_ids: [...s.brands], conversion: prev == null ? null : rate(s.brands.size, prev), drop: prev == null ? null : prev - s.brands.size };
    });
    let worst = -1, worstRate = 2;
    out.forEach((s, k) => { if (k && s.conversion != null && s.conversion < worstRate) { worstRate = s.conversion; worst = k; } });
    return out.map((s, k) => ({ ...s, biggest_drop: k === worst }));
  }

  // ----- owner & industry breakdowns -----
  const ownerRows = db.team.map((t) => {
    const od = deals.filter((d) => d.owner_id === t.owner_id);
    const oc = od.filter((d) => d.stage === "partner_confirmed");
    const of = od.filter((d) => ["partner_confirmed", "lost", "withdrawn"].includes(d.stage));
    const oo = od.filter(isOpen);
    const ob = brands.filter((b) => b.owner_id === t.owner_id).map((b) => b.brand_id);
    const obSet = new Set(ob);
    const reached = new Set(interactions.filter((i) => obSet.has(i.brand_id)).map((i) => i.brand_id));
    const replied = new Set(interactions.filter((i) => obSet.has(i.brand_id) && REPLY_TYPES.includes(i.event_type)).map((i) => i.brand_id));
    const myTasks = db.tasks.filter((x) => x.owner_id === t.owner_id && x.status !== "Done");
    const monthStart = asOf.slice(0, 8) + "01";
    return {
      owner_id: t.owner_id, owner_name: t.owner_name, brands_owned: ob.length, brands_reached: reached.size, reply_rate: rate(replied.size, reached.size),
      qualified: ob.filter((id) => statusOf(id) === "qualified").length,
      deals: od.length, open_deals: oo.length, open_value: oo.reduce((s, d) => s + d.proposed, 0), stalled: oo.filter((d) => d.stalled).length,
      confirmed: oc.length, rs_won: oc.reduce((s, d) => s + d.confirmed, 0), finished: of.length, win_rate: rate(oc.length, of.length),
      confirmed_this_month: oc.filter((d) => d.first_confirmed_at && d.first_confirmed_at >= monthStart).length,
      open_tasks: myTasks.length, overdue_tasks: myTasks.filter((x) => x.due_date && x.due_date < asOf).length,
      due_this_week: myTasks.filter((x) => x.due_date && x.due_date >= asOf && x.due_date <= addDays(asOf, 6)).length,
    };
  });
  const industries = [...new Set(brands.map((b) => b.industry))].sort();
  const industryRows = industries.map((ind) => {
    const bs = new Set(brands.filter((b) => b.industry === ind).map((b) => b.brand_id));
    const idl = deals.filter((d) => bs.has(d.brand_id));
    const ic = idl.filter((d) => d.stage === "partner_confirmed");
    const ifn = idl.filter((d) => ["partner_confirmed", "lost", "withdrawn"].includes(d.stage));
    const reached = new Set(interactions.filter((i) => bs.has(i.brand_id)).map((i) => i.brand_id));
    const replied = new Set(interactions.filter((i) => bs.has(i.brand_id) && REPLY_TYPES.includes(i.event_type)).map((i) => i.brand_id));
    return { industry: ind, brands: bs.size, brands_reached: reached.size, reply_rate: rate(replied.size, reached.size), deals: idl.length, confirmed: ic.length, finished: ifn.length, win_rate: rate(ic.length, ifn.length), rs_won: ic.reduce((s, d) => s + d.confirmed, 0), open_deals: idl.filter(isOpen).length };
  });

  // ----- per-brand latest facts -----
  const lastIntByBrand = new Map<string, Interaction>();
  const lastIntByContact = new Map<string, Interaction>();
  for (const i of interactions) { lastIntByBrand.set(i.brand_id, i); lastIntByContact.set(i.contact_id, i); }
  const details = new Map(db.interactionDetails.map((d) => [d.interaction_id, d]));

  // follow-ups: logged next_contact_date with no later interaction for that contact
  const followUps = interactions.filter((i) => details.get(i.interaction_id)?.follow_up_needed && details.get(i.interaction_id)?.next_contact_date)
    .map((i) => {
      const det = details.get(i.interaction_id)!;
      const later = interactions.some((j) => j.contact_id === i.contact_id && j.occurred_at > i.occurred_at);
      return { interaction: i, next_contact_date: det.next_contact_date!, next_action: det.next_action, done: later };
    }).filter((f) => !f.done);
  const nextContactByBrand = new Map<string, { date: string; action: string | null }>();
  for (const f of followUps) { const cur = nextContactByBrand.get(f.interaction.brand_id); if (!cur || f.next_contact_date < cur.date) nextContactByBrand.set(f.interaction.brand_id, { date: f.next_contact_date, action: f.next_action }); }

  // hot leads: latest reply positive, no meeting_booked after it, older than hot_lead_days
  const hotLeads: { brand_id: string; brand_name: string; contact_id: string; replied_at: string; days: number; owner_id: string }[] = [];
  for (const b of brands) {
    const bi = interactions.filter((i) => i.brand_id === b.brand_id);
    const lastReply = [...bi].reverse().find((i) => i.event_type === "replied");
    if (!lastReply || lastReply.outcome !== "positive") continue;
    if (bi.some((i) => ["meeting_booked", "meeting_held"].includes(i.event_type) && i.occurred_at > lastReply.occurred_at)) continue;
    if (deals.some((d) => d.brand_id === b.brand_id && !OPEN_STAGES.includes(d.stage))) continue; // already finished
    const days = daysBetween(lastReply.occurred_at, end);
    if (days > S.hot_lead_days) hotLeads.push({ brand_id: b.brand_id, brand_name: b.brand_name, contact_id: lastReply.contact_id, replied_at: lastReply.occurred_at, days, owner_id: b.owner_id });
  }

  const brandRows = brands.map((b) => {
    const li = lastIntByBrand.get(b.brand_id);
    const bd = deals.filter((d) => d.brand_id === b.brand_id);
    const deal = bd.find(isOpen) ?? bd.find((d) => d.stage === "partner_confirmed") ?? bd[0];
    const q = qual.get(b.brand_id);
    const optOutContacts = contacts.filter((c) => c.brand_id === b.brand_id && (optedOut.has(c.contact_id) || c.do_not_contact));
    return {
      brand_id: b.brand_id, brand_name: b.brand_name, industry: b.industry, owner_id: b.owner_id, owner_name: teamName(b.owner_id),
      status: statusOf(b.brand_id), status_reason: q?.reason ?? null, source_campaign_id: q?.sponsor_campaign_id ?? li?.sponsor_campaign_id ?? null,
      source_campaign: campName.get(q?.sponsor_campaign_id ?? li?.sponsor_campaign_id ?? "") ?? null,
      contacts: contacts.filter((c) => c.brand_id === b.brand_id).length, do_not_contact: optOutContacts.length > 0,
      last_interaction_at: li?.occurred_at ?? null, last_event: li?.event_type ?? null, last_outcome: li?.outcome ?? null,
      days_since_touch: li ? daysBetween(li.occurred_at, end) : null,
      deal_id: deal?.opportunity_id ?? null, deal_stage: deal?.stage ?? null, deal_value: deal ? (deal.stage === "partner_confirmed" ? deal.confirmed : deal.proposed) : null,
      next_contact: nextContactByBrand.get(b.brand_id) ?? null,
    };
  });

  return {
    asOf, end, db, settings: S, teamName, statusOf, optedOut, festStart,
    brands, contacts, interactions, activations, deals, open, confirmed, lost, withdrawn, qual, details,
    target, campaignRows, ownerRows, industryRows, brandRows, funnel, hotLeads, followUps, lastIntByContact, lastIntByBrand,
    projectionRows, teamReplyRate, teamWinRate, confirmationEvents,
    kpis: {
      as_of: asOf, target_version: target.target_version, target_effective_at: target.effective_at,
      qualified_brands: qualifiedBrands.length, qualified_goal: target.qualified_brands_goal, qualified_progress: rate(qualifiedBrands.length, target.qualified_brands_goal),
      confirmed_partnerships: confirmed.length, partnerships_goal: target.confirmed_partnerships_goal, partnerships_progress: rate(confirmed.length, target.confirmed_partnerships_goal),
      partnership_gap: gap, qualified_gap: Math.max(0, target.qualified_brands_goal - qualifiedBrands.length),
      confirmed_value_inr: confirmedValue, avg_deal_inr: confirmed.length ? Math.round(confirmedValue / confirmed.length) : null,
      open_deals: open.length, open_value_inr: open.reduce((s, d) => s + d.proposed, 0),
      open_by_stage: OPEN_STAGES.map((st) => ({ stage: st, count: open.filter((d) => d.stage === st).length, value: open.filter((d) => d.stage === st).reduce((s, d) => s + d.proposed, 0) })),
      negotiating: open.filter((d) => d.stage === "negotiating").length, negotiating_value_inr: open.filter((d) => d.stage === "negotiating").reduce((s, d) => s + d.proposed, 0),
      lost: lost.length, withdrawn: withdrawn.length, finished_deals: finished, win_rate: teamWinRate, total_deals: deals.length,
      stalled_deals: open.filter((d) => d.stalled).length,
      projected_confirmations: Math.round(projected * 10) / 10, projection_low_data: lowData,
      median_days_to_confirm: medianDaysToConfirm, stall_days_setting: S.stall_days,
      days_to_fest: daysToFest, fest_start: festStart, current_pace_per_week: currentPace, confirmations_last_14_days: recentConfirmations,
      required_pace_per_week: requiredPace, last_confirmation_at: lastConfirmation, team_reply_rate: teamReplyRate,
      cash_received: "not in data", sponsorship_spend: "not in data",
    },
  };
}

// ---------- trend (cumulative confirmed by day) ----------
export function trend(db: DB, asOf: string) {
  const start = dateOf(db.event.history_start);
  const out: { date: string; confirmed: number; value: number; goal: number }[] = [];
  const hist = sortBy(db.oppHistory, (h) => h.effective_at + h.history_id);
  const targets = sortBy(db.targets, (t) => t.effective_at);
  for (let d = start; d <= asOf; d = addDays(d, 1)) {
    const e = endOf(d);
    const latest = new Map<string, OppHistory>();
    for (const h of hist) { if (h.effective_at > e) break; latest.set(h.opportunity_id, h); }
    let c = 0, v = 0;
    for (const h of latest.values()) if (h.stage === "partner_confirmed") { c++; v += Number(h.confirmed_value_inr ?? 0); }
    const t = targets.filter((t) => t.effective_at <= e).pop() ?? targets[0];
    out.push({ date: d, confirmed: c, value: v, goal: t.confirmed_partnerships_goal });
  }
  return out;
}

// ---------- reply quality + weekly activity ----------
export function activityStats(s: Snapshot) {
  const replies = s.interactions.filter((i) => i.event_type === "replied");
  const outcomes = ["positive", "neutral", "not_interested", "wrong_contact"].map((o) => ({ outcome: o, count: replies.filter((r) => r.outcome === o).length }));
  const optOuts = s.interactions.filter((i) => i.event_type === "opt_out").length;
  const weeks = new Map<string, { week: string; outreach: number; replies: number; meetings: number }>();
  for (const i of s.interactions) {
    const d = dateOf(i.occurred_at); const dn = dnum(d); const monday = new Date((dn - ((new Date(dn * 864e5).getUTCDay() + 6) % 7)) * 864e5).toISOString().slice(0, 10);
    if (!weeks.has(monday)) weeks.set(monday, { week: monday, outreach: 0, replies: 0, meetings: 0 });
    const w = weeks.get(monday)!;
    if (i.event_type === "outreach_sent") w.outreach++; else if (i.event_type === "replied") w.replies++; else if (i.event_type === "meeting_held") w.meetings++;
  }
  return { outcomes, optOuts, weekly: [...weeks.values()].sort((a, b) => (a.week < b.week ? -1 : 1)) };
}

// ---------- tasks ----------
export function taskBucket(t: Task, asOf: string) {
  if (t.status === "Done") return "Done";
  if (!t.due_date) return "No date";
  if (t.due_date < asOf) return "Overdue";
  if (t.due_date === asOf) return "Today";
  if (t.due_date <= addDays(asOf, 6)) return "This week";
  return "Later";
}

// ---------- needs attention (section 7) ----------
export interface AttentionItem { key: string; type: string; severity: "High" | "Medium" | "Low"; headline: string; evidence: string; owner_id: string | null; value: number; threshold: string; brand_id?: string; opportunity_id?: string; contact_id?: string; sponsor_campaign_id?: string; task_id?: string }
export function attentionItems(s: Snapshot): AttentionItem[] {
  const k = s.kpis; const S = s.settings; const items: AttentionItem[] = [];
  const avgDeal = k.avg_deal_inr ?? 0;
  if (k.partnership_gap > 0 && (k.required_pace_per_week == null || k.required_pace_per_week > k.current_pace_per_week)) {
    items.push({ key: `behind:${k.as_of}`, type: "Behind target", severity: "High", headline: `${k.partnership_gap} partnerships short of goal ${k.partnerships_goal}`,
      evidence: `${k.confirmed_partnerships} of ${k.partnerships_goal} confirmed. Required pace ${k.required_pace_per_week == null ? "n/a (fest started)" : k.required_pace_per_week.toFixed(1) + "/wk"} vs current ${k.current_pace_per_week.toFixed(1)}/wk (last 14 days).`,
      owner_id: null, value: k.partnership_gap * avgDeal, threshold: "gap > 0 and required pace > current pace" });
  }
  for (const d of s.open.filter((d) => d.stalled)) items.push({ key: `stalled:${d.opportunity_id}`, type: "Stalled deal", severity: d.proposed > avgDeal ? "High" : "Medium",
    headline: `${d.brand_name} stuck in ${d.stage.replace("_", " ")} for ${d.days_in_stage} days`, evidence: `Rs ${d.proposed.toLocaleString("en-IN")} proposed; no stage change since ${dateOf(d.last_change)}.`,
    owner_id: d.owner_id, value: d.proposed, threshold: `> ${S.stall_days} days in stage`, opportunity_id: d.opportunity_id, brand_id: d.brand_id });
  for (const h of s.hotLeads) items.push({ key: `hot:${h.brand_id}`, type: "Hot lead not followed up", severity: "High", headline: `${h.brand_name} replied positive ${h.days} days ago, no meeting booked`,
    evidence: `Positive reply on ${dateOf(h.replied_at)}; no meeting_booked after it.`, owner_id: h.owner_id, value: avgDeal, threshold: `> ${S.hot_lead_days} days`, brand_id: h.brand_id, contact_id: h.contact_id });
  for (const b of s.brandRows.filter((b) => b.status === "qualified" && !s.deals.some((d) => d.brand_id === b.brand_id))) items.push({ key: `qualnodeal:${b.brand_id}`, type: "Qualified, no deal", severity: "Medium",
    headline: `${b.brand_name} is qualified but has no deal`, evidence: `Qualified${b.status_reason ? ": " + b.status_reason : ""}`, owner_id: b.owner_id, value: avgDeal, threshold: "qualified and no opportunity", brand_id: b.brand_id });
  for (const t of s.db.tasks.filter((t) => t.status !== "Done" && t.due_date && t.due_date < s.asOf)) items.push({ key: `task:${t.task_id}`, type: "Overdue task", severity: "Medium",
    headline: `Overdue: ${t.title}`, evidence: `Due ${t.due_date}, ${daysBetween(t.due_date!, s.asOf)} days ago.`, owner_id: t.owner_id, value: 0, threshold: "due date before as-of", task_id: t.task_id });
  for (const f of s.followUps.filter((f) => f.next_contact_date < s.asOf)) items.push({ key: `followup:${f.interaction.interaction_id}`, type: "Follow-up overdue", severity: "Medium",
    headline: `Follow-up with ${s.db.contacts.find((c) => c.contact_id === f.interaction.contact_id)?.contact_name ?? "contact"} (${s.db.brands.find((b) => b.brand_id === f.interaction.brand_id)?.brand_name}) was due ${f.next_contact_date}`,
    evidence: `Next action: ${f.next_action ?? "—"}; no later interaction logged.`, owner_id: f.interaction.owner_id, value: 0, threshold: "next contact date passed", brand_id: f.interaction.brand_id, contact_id: f.interaction.contact_id });
  for (const c of s.campaignRows.filter((c) => c.flag === "Stop (review)" || c.flag === "Change")) items.push({ key: `campaign:${c.sponsor_campaign_id}:${c.flag}`, type: "Weak campaign", severity: c.flag.startsWith("Stop") ? "High" : "Medium",
    headline: `${c.campaign_name} flagged ${c.flag}`, evidence: c.flag_reason, owner_id: c.owner_id, value: c.open_value, threshold: "campaign flag rules (15.7)", sponsor_campaign_id: c.sponsor_campaign_id });
  const avgOpen = s.ownerRows.reduce((a, o) => a + o.open_deals, 0) / (s.ownerRows.length || 1);
  const avgOver = s.ownerRows.reduce((a, o) => a + o.overdue_tasks, 0) / (s.ownerRows.length || 1);
  for (const o of s.ownerRows) if ((avgOpen && o.open_deals > S.overload_factor * avgOpen) || (avgOver && o.overdue_tasks > S.overload_factor * avgOver)) items.push({ key: `overload:${o.owner_id}`, type: "Owner overloaded", severity: "Low",
    headline: `${o.owner_name} carries ${o.open_deals} open deals, ${o.overdue_tasks} overdue tasks`, evidence: `Team average ${avgOpen.toFixed(1)} open deals, ${avgOver.toFixed(1)} overdue tasks.`, owner_id: o.owner_id, value: o.open_value, threshold: `> ${S.overload_factor}x team average` });
  for (const cid of s.optedOut) { const c = s.db.contacts.find((x) => x.contact_id === cid); if (!c) continue; const b = s.db.brands.find((x) => x.brand_id === c.brand_id);
    items.push({ key: `dnc:${cid}`, type: "Do not contact", severity: "Low", headline: `${c.contact_name} (${b?.brand_name}) opted out`, evidence: "Do not contact this person.", owner_id: b?.owner_id ?? null, value: 0, threshold: "opt-out recorded", contact_id: cid, brand_id: c.brand_id }); }
  const sev = { High: 0, Medium: 1, Low: 2 };
  return items.sort((a, b) => sev[a.severity] - sev[b.severity] || b.value - a.value);
}

// ---------- activity feed ----------
export function activityFeed(s: Snapshot, opts: { owner?: string; limit?: number } = {}) {
  const ev: { at: string; kind: string; text: string; brand_id?: string; opportunity_id?: string; owner_id?: string | null }[] = [];
  for (const d of s.deals) d.history.forEach((h, k) => {
    const prev = k ? d.history[k - 1] : null;
    if (!prev) return;
    if (h.stage === prev.stage && h.proposed_value_inr === prev.proposed_value_inr && h.confirmed_value_inr === prev.confirmed_value_inr && h.owner_id === prev.owner_id) return;
    const kind = h.stage === "partner_confirmed" && prev.stage !== "partner_confirmed" ? "confirmed" : ["lost", "withdrawn"].includes(h.stage) && h.stage !== prev.stage ? "lost" : h.stage !== prev.stage ? "stage" : "edit";
    const text = kind === "confirmed" ? `${d.brand_name} confirmed at Rs ${Number(h.confirmed_value_inr ?? 0).toLocaleString("en-IN")}` : kind === "lost" ? `${d.brand_name} ${h.stage}` : kind === "stage" ? `${d.brand_name} moved to ${h.stage.replace("_", " ")}` : `${d.brand_name} deal updated`;
    ev.push({ at: h.effective_at, kind, text, brand_id: d.brand_id, opportunity_id: d.opportunity_id, owner_id: h.owner_id });
  });
  for (const i of s.interactions.filter((i) => ["replied", "meeting_held", "meeting_booked", "opt_out"].includes(i.event_type) || i.source === "user")) {
    const b = s.db.brands.find((x) => x.brand_id === i.brand_id);
    ev.push({ at: i.occurred_at, kind: "interaction", text: `${b?.brand_name}: ${i.event_type.replace("_", " ")}${i.outcome ? " (" + i.outcome.replace("_", " ") + ")" : ""}`, brand_id: i.brand_id, owner_id: i.owner_id ?? b?.owner_id });
  }
  for (const t of s.db.tasks.filter((t) => t.completed_at && t.completed_at <= s.end)) ev.push({ at: t.completed_at!, kind: "task", text: `Task done: ${t.title}`, owner_id: t.owner_id });
  let out = ev.filter((e) => e.at <= s.end);
  if (opts.owner) { const mine = new Set(s.db.brands.filter((b) => b.owner_id === opts.owner).map((b) => b.brand_id)); out = out.filter((e) => e.owner_id === opts.owner || (e.brand_id && mine.has(e.brand_id))); }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, opts.limit ?? 20);
}

// ---------- brand timeline ----------
export function brandTimeline(s: Snapshot, brand_id: string) {
  const out: { at: string; kind: string; title: string; detail: string; contact_id?: string; campaign_id?: string; channel?: string; outcome?: string; source?: string; interaction_id?: string; origin?: string | null; logged_by?: string | null; extra?: Record<string, unknown> }[] = [];
  for (const i of s.interactions.filter((i) => i.brand_id === brand_id)) {
    const det = s.details.get(i.interaction_id);
    out.push({ at: i.occurred_at, kind: i.event_type, title: i.event_type.replace(/_/g, " "), detail: det?.notes || i.summary || "", contact_id: i.contact_id, campaign_id: i.sponsor_campaign_id, channel: i.channel, outcome: i.outcome, source: i.source ?? "original", interaction_id: i.interaction_id, origin: i.origin_interaction_id, logged_by: i.owner_id, extra: det ? { ...det } : undefined });
  }
  for (const q of s.db.qualification.filter((q) => q.brand_id === brand_id && q.effective_at <= s.end)) out.push({ at: q.effective_at, kind: "status", title: `Status: ${q.qualification_status}`, detail: q.reason, source: q.source ?? "original", campaign_id: q.sponsor_campaign_id ?? undefined });
  for (const d of s.deals.filter((d) => d.brand_id === brand_id)) for (const h of d.history) out.push({ at: h.effective_at, kind: "deal", title: `Deal: ${h.stage.replace("_", " ")}`, detail: `Proposed Rs ${Number(h.proposed_value_inr ?? 0).toLocaleString("en-IN")}${h.stage === "partner_confirmed" ? `, confirmed Rs ${Number(h.confirmed_value_inr ?? 0).toLocaleString("en-IN")}` : ""}${h.note ? ` — ${h.note}` : ""}`, source: h.source ?? "original" });
  const dealIds = new Set(s.deals.filter((d) => d.brand_id === brand_id).map((d) => d.opportunity_id));
  for (const t of s.db.tasks.filter((t) => (t.linked_type === "brand" && t.linked_id === brand_id) || (t.linked_type === "deal" && dealIds.has(t.linked_id ?? "")))) {
    out.push({ at: t.created_at, kind: "task", title: `Task created: ${t.title}`, detail: `Owner ${s.teamName(t.owner_id)}, due ${t.due_date ?? "—"}`, source: "user" });
    if (t.completed_at) out.push({ at: t.completed_at, kind: "task", title: `Task done: ${t.title}`, detail: "", source: "user" });
  }
  return out.filter((e) => e.at <= s.end).sort((a, b) => (a.at < b.at ? 1 : -1));
}

export type { Brand, Opportunity, Contact };
