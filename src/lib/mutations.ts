// Every write in the app goes through here (UI modals and chatbot "Confirm" both call /api/mutate).
// Role rules from spec 3.3 are enforced server-side.
import { tx, query } from "./db";
import type { User } from "./types";

export class MutationError extends Error { status = 400; constructor(msg: string, status = 400) { super(msg); this.status = status; } }

const rid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();

/** App clock: the selected as-of date with the current IST time of day (so new records show at that as-of date). */
export function appNow(asOf: string) {
  const ist = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(11, 19);
  return `${asOf}T${ist}+05:30`;
}
const realNow = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 19) + "+05:30";

type P = Record<string, unknown>;
const str = (v: unknown) => (v == null || v === "" ? null : String(v));
const req = (p: P, ...keys: string[]) => { for (const k of keys) if (p[k] == null || p[k] === "") throw new MutationError(`Missing required field: ${k}`); };
const isLead = (u: User) => u.role === "lead";

/** Optional contact details (phone, email, LinkedIn, other). Light validation; free text otherwise. */
function contactDetails(src: P | null | undefined) {
  const d = { phone: str(src?.phone)?.trim() ?? null, email: str(src?.email)?.trim() ?? null, linkedin: str(src?.linkedin)?.trim() ?? null, other_details: str(src?.other_details)?.trim() ?? null };
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) throw new MutationError("Email address looks invalid");
  if (d.phone && !/^[+\d][\d\s()-]{6,19}$/.test(d.phone)) throw new MutationError("Phone number looks invalid (digits, spaces, +, - only)");
  return d;
}

async function one(sql: string, params: unknown[]) { return (await query(sql, params))[0]; }
async function teamName(owner_id: string | null) { if (!owner_id) return null; return ((await one(`select owner_name from team where owner_id=$1`, [owner_id]))?.owner_name as string) ?? null; }

async function latestHistory(opportunity_id: string, asOfEnd: string) {
  return one(`select * from opportunity_history where opportunity_id=$1 and effective_at <= $2 order by effective_at desc, history_id desc limit 1`, [opportunity_id, asOfEnd]);
}
/** Timestamp after the given one (keeps ordering when the app clock is earlier than the latest row on the same day). */
function after(stamp: string, prev: string | undefined) {
  if (!prev || stamp > prev) return stamp;
  const d = new Date(prev.slice(0, 19) + "Z"); d.setUTCSeconds(d.getUTCSeconds() + 1);
  return d.toISOString().slice(0, 19) + "+05:30";
}

export async function mutate(user: User, action: string, p: P, asOf: string): Promise<P> {
  const now = appNow(asOf);
  const end = `${asOf}T23:59:59+05:30`;
  const me = user.owner_id;

  switch (action) {
    // ---------------- interactions ----------------
    case "log_interaction": {
      // A brand and/or contact found during outreach can be created in the same save (new_brand / new_contact).
      const nb = (p.new_brand ?? null) as { brand_name?: string; industry?: string; owner_id?: string } | null;
      const nc = (p.new_contact ?? null) as { contact_name?: string; job_title?: string } | null;
      const ncDetails = nc ? contactDetails(nc as P) : null;
      req(p, "sponsor_campaign_id", "channel", "event_type", "outcome");
      if (!nb) req(p, "brand_id");
      if (!nc) req(p, "contact_id");
      if (nb && (!nb.brand_name?.trim() || !nb.industry?.trim())) throw new MutationError("New brand needs a name and an industry");
      if (nc && (!nc.contact_name?.trim() || !nc.job_title?.trim())) throw new MutationError("New contact needs a name and a job title");
      const logged_by = str(p.logged_by) ?? me;
      const occurred_at = str(p.occurred_at) ?? now;
      let newBrandId: string | null = null, newContactId: string | null = null, newBrandOwner: string | null = null, newBrandOwnerName: string | null = null;
      if (nb) {
        const dup = await one(`select brand_id from brands where lower(trim(brand_name)) = lower(trim($1))`, [nb.brand_name]);
        if (dup) throw new MutationError(`"${nb.brand_name}" already exists. Pick it from the brand list instead.`);
        newBrandId = rid("UB");
        newBrandOwner = (isLead(user) ? str(nb.owner_id) : null) ?? me ?? logged_by;
        if (!newBrandOwner) throw new MutationError("Pick an owner for the new brand");
        newBrandOwnerName = await teamName(newBrandOwner);
      }
      const brand_id = newBrandId ?? String(p.brand_id);
      const brand = nb ? { brand_name: nb.brand_name!.trim(), owner_id: newBrandOwner } : await one(`select brand_name, owner_id from brands where brand_id=$1`, [brand_id]);
      if (nc) newContactId = rid("UCON");
      const contact_id = newContactId ?? String(p.contact_id);
      const contact = nc ? { contact_name: nc.contact_name!.trim() } : await one(`select contact_name from sponsor_contacts where contact_id=$1 and brand_id=$2`, [contact_id, brand_id]);
      const camp = await one(`select campaign_name from sponsor_campaigns where sponsor_campaign_id=$1`, [p.sponsor_campaign_id]);
      if (!brand || !contact || !camp) throw new MutationError("Unknown brand, contact or campaign");
      const id = rid("USI");
      const followUp = !!p.follow_up_needed;
      if (followUp) req(p, "next_contact_date", "next_action");
      let task_id: string | null = null;
      await tx(async (q) => {
        if (newBrandId) {
          await q(`insert into brands (brand_id, brand_name, industry, owner_name, owner_id, created_at, source, created_by, updated_at) values ($1,$2,$3,$4,$5,$6,'user',$7,$8)`, [newBrandId, brand.brand_name, nb!.industry!.trim(), newBrandOwnerName, newBrandOwner, occurred_at, user.user_id, realNow()]);
          await q(`insert into brand_qualification values ($1,$2,'unreviewed','Brand added in app while logging an interaction; fit not assessed.',$3,$4,$5,$6,'user',$7,$8)`, [rid("UBQ"), brand.brand_name, camp.campaign_name, occurred_at, newBrandId, p.sponsor_campaign_id, user.user_id, realNow()]);
        }
        if (newContactId) await q(`insert into sponsor_contacts (contact_id, contact_name, job_title, brand_name, brand_id, created_at, source, created_by, updated_at, phone, email, linkedin, other_details) values ($1,$2,$3,$4,$5,$6,'user',$7,$8,$9,$10,$11,$12)`, [newContactId, contact.contact_name, nc!.job_title!.trim(), brand.brand_name, brand_id, occurred_at, user.user_id, realNow(), ncDetails!.phone, ncDetails!.email, ncDetails!.linkedin, ncDetails!.other_details]);
        await q(`insert into sponsor_interactions (interaction_id, brand_name, contact_name, campaign_name, channel, event_type, outcome, summary, occurred_at, attempt_id, origin_interaction_id, brand_id, contact_id, sponsor_campaign_id, owner_id, source, created_by, updated_at)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'user',$16,$17)`,
          [id, brand.brand_name, contact.contact_name, camp.campaign_name, p.channel, p.event_type, p.outcome, str(p.notes) ?? `Logged ${String(p.event_type).replace(/_/g, " ")}`, occurred_at, id, str(p.origin_interaction_id), brand_id, contact_id, p.sponsor_campaign_id, logged_by, user.user_id, realNow()]);
        await q(`insert into interaction_details values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [id, str(p.sentiment), str(p.notes), followUp, followUp ? str(p.next_contact_date) : null, followUp ? str(p.next_action) : null, p.budget_mentioned_inr ? Number(p.budget_mentioned_inr) : null,
            Array.isArray(p.interest_areas) ? (p.interest_areas as string[]).join(", ") : str(p.interest_areas), p.decision_maker_involved == null || p.decision_maker_involved === "" ? null : !!p.decision_maker_involved,
            Array.isArray(p.objections) ? (p.objections as string[]).join(", ") : str(p.objections)]);
        if (p.event_type === "opt_out" || p.outcome === "do_not_contact") await q(`update sponsor_contacts set do_not_contact=true, updated_at=$2 where contact_id=$1`, [contact_id, realNow()]);
        if (followUp && p.create_task !== false) {
          task_id = rid("TASK");
          await q(`insert into tasks values ($1,$2,$3,'brand',$4,$5,$6,$7,'Medium','To do','interaction',$8,$9,null)`,
            [task_id, `${p.next_action}: ${contact.contact_name} (${brand.brand_name})`, str(p.notes), brand_id, contact_id, logged_by, p.next_contact_date, user.user_id, now]);
          await q(`insert into task_comments values ($1,$2,$3,$4,$5,'activity')`, [rid("C"), task_id, user.user_id, "Created from interaction log", now]);
        }
      });
      const qual = await one(`select qualification_status from brand_qualification where brand_id=$1 and effective_at <= $2 order by effective_at desc limit 1`, [brand_id, end]);
      return { interaction_id: id, brand_id, contact_id, new_brand: !!newBrandId, new_contact: !!newContactId, task_id, suggest_qualify: p.outcome === "positive" && qual?.qualification_status !== "qualified", brand_name: brand.brand_name };
    }
    case "update_interaction": {
      req(p, "interaction_id");
      const row = await one(`select source from sponsor_interactions where interaction_id=$1`, [p.interaction_id]);
      if (!row) throw new MutationError("Interaction not found", 404);
      if (row.source !== "user") throw new MutationError("Only interactions logged in the app can be edited");
      await tx(async (q) => {
        await q(`update sponsor_interactions set outcome=coalesce($2,outcome), event_type=coalesce($3,event_type), summary=coalesce($4,summary), occurred_at=coalesce($5,occurred_at), updated_at=$6 where interaction_id=$1`, [p.interaction_id, str(p.outcome), str(p.event_type), str(p.notes), str(p.occurred_at), realNow()]);
        await q(`update interaction_details set notes=coalesce($2,notes), sentiment=coalesce($3,sentiment), next_contact_date=coalesce($4,next_contact_date), next_action=coalesce($5,next_action) where interaction_id=$1`, [p.interaction_id, str(p.notes), str(p.sentiment), str(p.next_contact_date), str(p.next_action)]);
      });
      return { ok: true };
    }
    case "reschedule_follow_up": {
      req(p, "interaction_id", "next_contact_date");
      await tx(async (q) => { await q(`update interaction_details set next_contact_date=$2, follow_up_needed=true where interaction_id=$1`, [p.interaction_id, p.next_contact_date]); });
      return { ok: true };
    }
    case "delete_interaction": {
      req(p, "interaction_id");
      const row = await one(`select source from sponsor_interactions where interaction_id=$1`, [p.interaction_id]);
      if (row?.source !== "user") throw new MutationError("Only interactions logged in the app can be deleted");
      await tx(async (q) => { await q(`delete from interaction_details where interaction_id=$1`, [p.interaction_id]); await q(`delete from sponsor_interactions where interaction_id=$1`, [p.interaction_id]); });
      return { ok: true };
    }

    // ---------------- brands & contacts ----------------
    case "add_contact": {
      req(p, "brand_id", "contact_name", "job_title");
      const b = await one(`select brand_name from brands where brand_id=$1`, [p.brand_id]);
      if (!b) throw new MutationError("Unknown brand");
      const id = rid("UCON"); const det = contactDetails(p);
      await tx(async (q) => { await q(`insert into sponsor_contacts (contact_id, contact_name, job_title, brand_name, brand_id, created_at, source, created_by, updated_at, phone, email, linkedin, other_details) values ($1,$2,$3,$4,$5,$6,'user',$7,$8,$9,$10,$11,$12)`, [id, p.contact_name, p.job_title, b.brand_name, p.brand_id, now, user.user_id, realNow(), det.phone, det.email, det.linkedin, det.other_details]); });
      return { contact_id: id };
    }
    case "update_contact": {
      req(p, "contact_id", "contact_name", "job_title");
      const c = await one(`select contact_id from sponsor_contacts where contact_id=$1`, [p.contact_id]);
      if (!c) throw new MutationError("Contact not found", 404);
      const det = contactDetails(p);
      await tx(async (q) => { await q(`update sponsor_contacts set contact_name=$2, job_title=$3, phone=$4, email=$5, linkedin=$6, other_details=$7, updated_at=$8 where contact_id=$1`, [p.contact_id, String(p.contact_name).trim(), String(p.job_title).trim(), det.phone, det.email, det.linkedin, det.other_details, realNow()]); });
      return { ok: true };
    }
    case "add_brand": {
      req(p, "brand_name", "industry");
      const owner = isLead(user) ? str(p.owner_id) ?? me : me;
      if (!owner) throw new MutationError("Owner required");
      const id = rid("UB"); const ownerName = await teamName(owner);
      await tx(async (q) => {
        await q(`insert into brands (brand_id, brand_name, industry, owner_name, owner_id, created_at, source, created_by, updated_at) values ($1,$2,$3,$4,$5,$6,'user',$7,$8)`, [id, p.brand_name, p.industry, ownerName, owner, now, user.user_id, realNow()]);
        await q(`insert into brand_qualification (history_id, brand_name, qualification_status, reason, source_campaign_name, effective_at, brand_id, sponsor_campaign_id, source, created_by, updated_at) values ($1,$2,'unreviewed','Brand added in app; fit not assessed.',null,$3,$4,null,'user',$5,$6)`, [rid("UBQ"), p.brand_name, now, id, user.user_id, realNow()]);
      });
      return { brand_id: id };
    }
    case "change_brand_status": {
      req(p, "brand_id", "status", "reason");
      if (!["unreviewed", "engaged", "qualified", "unqualified", "dormant"].includes(String(p.status))) throw new MutationError("Invalid status");
      const b = await one(`select brand_name from brands where brand_id=$1`, [p.brand_id]);
      const prev = await one(`select * from brand_qualification where brand_id=$1 and effective_at <= $2 order by effective_at desc limit 1`, [p.brand_id, end]);
      const camp = str(p.sponsor_campaign_id) ?? (prev?.sponsor_campaign_id as string) ?? null;
      const campName = camp ? (await one(`select campaign_name from sponsor_campaigns where sponsor_campaign_id=$1`, [camp]))?.campaign_name : null;
      await tx(async (q) => { await q(`insert into brand_qualification values ($1,$2,$3,$4,$5,$6,$7,$8,'user',$9,$10)`, [rid("UBQ"), b?.brand_name, p.status, p.reason, campName, after(now, prev?.effective_at as string), p.brand_id, camp, user.user_id, realNow()]); });
      return { ok: true };
    }
    case "reassign_brand": {
      if (!isLead(user)) throw new MutationError("Only the lead can reassign owners", 403);
      req(p, "brand_id", "owner_id");
      const ownerName = await teamName(String(p.owner_id));
      await tx(async (q) => { await q(`update brands set owner_id=$2, owner_name=$3, updated_at=$4 where brand_id=$1`, [p.brand_id, p.owner_id, ownerName, realNow()]); });
      return { ok: true };
    }

    // ---------------- deals ----------------
    case "create_deal": {
      req(p, "brand_id", "sponsor_campaign_id", "proposed_value_inr");
      const owner = isLead(user) ? str(p.owner_id) ?? me : me;
      if (!owner) throw new MutationError("Owner required");
      const stage = str(p.stage) ?? "prospecting";
      const b = await one(`select brand_name from brands where brand_id=$1`, [p.brand_id]);
      const camp = await one(`select campaign_name from sponsor_campaigns where sponsor_campaign_id=$1`, [p.sponsor_campaign_id]);
      const contact = p.primary_contact_id ? await one(`select contact_name from sponsor_contacts where contact_id=$1`, [p.primary_contact_id]) : null;
      if (!b || !camp) throw new MutationError("Unknown brand or campaign");
      const id = rid("UO"); const name = `${b.brand_name} festival partnership`;
      const confirmed = stage === "partner_confirmed" ? Number(p.confirmed_value_inr ?? p.proposed_value_inr) : 0;
      const ownerName = await teamName(owner);
      await tx(async (q) => {
        await q(`insert into partner_opportunities values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'user',$11,$12)`, [id, name, b.brand_name, contact?.contact_name ?? null, camp.campaign_name, str(p.support_type) ?? "cash", now, p.brand_id, str(p.primary_contact_id), p.sponsor_campaign_id, user.user_id, realNow()]);
        await q(`insert into opportunity_history values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'user',$13,$14)`, [rid("UOH"), name, b.brand_name, stage, Number(p.proposed_value_inr), confirmed, ownerName, now, id, p.brand_id, owner, str(p.note), user.user_id, realNow()]);
      });
      return { opportunity_id: id };
    }
    case "update_deal": {
      req(p, "opportunity_id");
      const last = await latestHistory(String(p.opportunity_id), end);
      if (!last) throw new MutationError("Deal not found at this as-of date", 404);
      if (!isLead(user) && last.owner_id !== me) throw new MutationError("Members can only edit their own deals", 403);
      const newOwner = str(p.owner_id) ?? (last.owner_id as string);
      if (newOwner !== last.owner_id && !isLead(user)) throw new MutationError("Only the lead can reassign owners", 403);
      const stage = str(p.stage) ?? (last.stage as string);
      const proposed = p.proposed_value_inr != null && p.proposed_value_inr !== "" ? Number(p.proposed_value_inr) : Number(last.proposed_value_inr ?? 0);
      let confirmed = 0;
      if (stage === "partner_confirmed") confirmed = p.confirmed_value_inr != null && p.confirmed_value_inr !== "" ? Number(p.confirmed_value_inr) : last.stage === "partner_confirmed" ? Number(last.confirmed_value_inr) : proposed;
      if (proposed < 0 || confirmed < 0) throw new MutationError("Values must be positive");
      const id = rid("UOH"); const ownerName = await teamName(newOwner);
      await tx(async (q) => {
        await q(`insert into opportunity_history values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'user',$13,$14)`, [id, last.opportunity_name, last.brand_name, stage, proposed, confirmed, ownerName, after(now, last.effective_at as string), p.opportunity_id, last.brand_id, newOwner, str(p.note), user.user_id, realNow()]);
        if (p.note) await q(`insert into deal_notes values ($1,$2,$3,$4,$5)`, [rid("N"), p.opportunity_id, user.user_id, `${last.stage !== stage ? `[${last.stage} → ${stage}] ` : ""}${p.note}`, now]);
      });
      return { history_id: id, from: last.stage, to: stage };
    }
    case "add_deal_note": {
      req(p, "opportunity_id", "text");
      await tx(async (q) => { await q(`insert into deal_notes values ($1,$2,$3,$4,$5)`, [rid("N"), p.opportunity_id, user.user_id, p.text, now]); });
      return { ok: true };
    }

    // ---------------- tasks ----------------
    case "create_task": {
      req(p, "title", "due_date");
      const owner = str(p.owner_id) ?? me;
      if (!owner) throw new MutationError("Owner required (the lead account must pick an owner)");
      if (!isLead(user) && owner !== me) throw new MutationError("Members can only assign tasks to themselves", 403);
      const id = rid("TASK");
      await tx(async (q) => {
        await q(`insert into tasks values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,null)`, [id, p.title, str(p.description), str(p.linked_type), str(p.linked_id), str(p.contact_id), owner, p.due_date, str(p.priority) ?? "Medium", str(p.status) ?? "To do", str(p.source) ?? "manual", user.user_id, now]);
        await q(`insert into task_comments values ($1,$2,$3,$4,$5,'activity')`, [rid("C"), id, user.user_id, `Created${p.source === "ai" ? " by AI copilot (confirmed by user)" : ""}`, now]);
      });
      return { task_id: id };
    }
    case "update_task": {
      req(p, "task_id");
      const t = await one(`select * from tasks where task_id=$1`, [p.task_id]);
      if (!t) throw new MutationError("Task not found", 404);
      if (!isLead(user) && t.owner_id !== me) throw new MutationError("Members can only edit their own tasks", 403);
      if (p.owner_id && p.owner_id !== t.owner_id && !isLead(user)) throw new MutationError("Only the lead can reassign tasks", 403);
      const fields = ["title", "description", "linked_type", "linked_id", "contact_id", "owner_id", "due_date", "priority", "status"] as const;
      const changes: string[] = [];
      const next: P = { ...t };
      for (const f of fields) if (p[f] !== undefined && p[f] !== t[f]) { next[f] = p[f] === "" ? null : p[f]; changes.push(f); }
      if (!changes.length) return { ok: true };
      if (changes.includes("status")) next.completed_at = next.status === "Done" ? now : null;
      await tx(async (q) => {
        await q(`update tasks set title=$2, description=$3, linked_type=$4, linked_id=$5, contact_id=$6, owner_id=$7, due_date=$8, priority=$9, status=$10, completed_at=$11 where task_id=$1`, [p.task_id, next.title, next.description, next.linked_type, next.linked_id, next.contact_id, next.owner_id, next.due_date, next.priority, next.status, next.completed_at]);
        await q(`insert into task_comments values ($1,$2,$3,$4,$5,'activity')`, [rid("C"), p.task_id, user.user_id, next.status === "Done" && changes.includes("status") ? "Marked done" : `Edited: ${changes.join(", ")}`, now]);
      });
      return { ok: true };
    }
    case "delete_task": {
      req(p, "task_id");
      const t = await one(`select owner_id from tasks where task_id=$1`, [p.task_id]);
      if (!t) throw new MutationError("Task not found", 404);
      if (!isLead(user) && t.owner_id !== me) throw new MutationError("Members can only delete their own tasks", 403);
      await tx(async (q) => { await q(`delete from task_comments where task_id=$1`, [p.task_id]); await q(`delete from tasks where task_id=$1`, [p.task_id]); });
      return { ok: true };
    }
    case "add_task_comment": {
      req(p, "task_id", "text");
      await tx(async (q) => { await q(`insert into task_comments values ($1,$2,$3,$4,$5,'comment')`, [rid("C"), p.task_id, user.user_id, p.text, now]); });
      return { ok: true };
    }

    // ---------------- campaigns ----------------
    case "create_campaign": {
      req(p, "campaign_name", "channel");
      const owner = isLead(user) ? str(p.owner_id) ?? me : me;
      if (!owner) throw new MutationError("Owner required");
      const id = rid("USC"); const ownerName = await teamName(owner);
      await tx(async (q) => {
        await q(`insert into sponsor_campaigns values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'user',$11,$12)`, [id, p.campaign_name, p.channel, str(p.objective), str(p.audience), ownerName, owner, str(p.planned_start_at), str(p.planned_end_at), now, user.user_id, realNow()]);
        await q(`insert into campaign_status values ($1,$2,$3,$4)`, [id, str(p.status) ?? "Active", user.user_id, now]);
      });
      return { sponsor_campaign_id: id };
    }
    case "update_campaign": {
      req(p, "sponsor_campaign_id");
      const c = await one(`select * from sponsor_campaigns where sponsor_campaign_id=$1`, [p.sponsor_campaign_id]);
      if (!c) throw new MutationError("Campaign not found", 404);
      if (!isLead(user) && c.owner_id !== me) throw new MutationError("Members can only edit their own campaigns", 403);
      if (p.owner_id && p.owner_id !== c.owner_id && !isLead(user)) throw new MutationError("Only the lead can reassign owners", 403);
      const owner = str(p.owner_id) ?? (c.owner_id as string); const ownerName = await teamName(owner);
      await tx(async (q) => {
        await q(`update sponsor_campaigns set campaign_name=$2, channel=$3, objective=$4, audience=$5, owner_id=$6, owner_name=$7, planned_start_at=$8, planned_end_at=$9, updated_at=$10 where sponsor_campaign_id=$1`,
          [p.sponsor_campaign_id, str(p.campaign_name) ?? c.campaign_name, str(p.channel) ?? c.channel, str(p.objective) ?? c.objective, str(p.audience) ?? c.audience, owner, ownerName, str(p.planned_start_at) ?? c.planned_start_at, str(p.planned_end_at) ?? c.planned_end_at, realNow()]);
        if (p.status) await q(`insert into campaign_status values ($1,$2,$3,$4) on conflict (sponsor_campaign_id) do update set status=$2, updated_by=$3, updated_at=$4`, [p.sponsor_campaign_id, p.status, user.user_id, now]);
      });
      return { ok: true };
    }
    case "record_decision": {
      req(p, "sponsor_campaign_id", "decision", "reason");
      if (!["Scale", "Change", "Stop", "Keep as is"].includes(String(p.decision))) throw new MutationError("Decision must be Scale, Change, Stop or Keep as is");
      const c = await one(`select owner_id from sponsor_campaigns where sponsor_campaign_id=$1`, [p.sponsor_campaign_id]);
      if (!c) throw new MutationError("Campaign not found", 404);
      if (!isLead(user) && c.owner_id !== me) throw new MutationError("Members can only record decisions on their own campaigns", 403);
      const id = rid("DEC");
      await tx(async (q) => {
        await q(`insert into campaign_decisions values ($1,$2,$3,$4,$5,$6,$7)`, [id, p.sponsor_campaign_id, p.decision, p.reason, str(p.flag_at_time), user.user_id, now]);
        if (p.decision === "Stop" && p.set_stopped) await q(`insert into campaign_status values ($1,'Stopped',$2,$3) on conflict (sponsor_campaign_id) do update set status='Stopped', updated_by=$2, updated_at=$3`, [p.sponsor_campaign_id, user.user_id, now]);
      });
      return { decision_id: id };
    }

    // ---------------- misc ----------------
    case "dismiss_item": {
      req(p, "item_key", "reason");
      await tx(async (q) => { await q(`insert into dismissed_items values ($1,$2,$3,$4) on conflict (item_key,user_id) do update set reason=$3, dismissed_at=$4`, [p.item_key, user.user_id, p.reason, now]); });
      return { ok: true };
    }
    case "restore_item": {
      req(p, "item_key");
      await tx(async (q) => { await q(`delete from dismissed_items where item_key=$1 and user_id=$2`, [p.item_key, user.user_id]); });
      return { ok: true };
    }
    case "update_settings": {
      if (!isLead(user)) throw new MutationError("Only the lead can change thresholds", 403);
      await tx(async (q) => { for (const k of ["stall_days", "hot_lead_days", "overload_factor", "min_finished_deals"]) if (p[k] != null && p[k] !== "" && !isNaN(Number(p[k]))) await q(`update settings set value=$2 where key=$1`, [k, String(Number(p[k]))]); });
      return { ok: true };
    }
    default:
      throw new MutationError(`Unknown action ${action}`);
  }
}
