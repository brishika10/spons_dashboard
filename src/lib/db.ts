// Database access. Uses hosted Postgres when DATABASE_URL is set (production / Vercel),
// otherwise an embedded Postgres (PGlite) stored in ./data/pglite for zero-setup local dev.
import fs from "fs";
import path from "path";
import type { DB } from "./types";

type Q = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
interface Conn { query: Q; exec: (sql: string) => Promise<void>; tx: <T>(fn: (q: Q) => Promise<T>) => Promise<T> }

const g = globalThis as unknown as { __cfConn?: Promise<Conn> };

async function connect(): Promise<Conn> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const sql = postgres(url, { max: 3, prepare: false, idle_timeout: 20 });
    const mk = (s: typeof sql): Q => async (q, p = []) => (await s.unsafe(q, p as never[])) as unknown as Record<string, unknown>[];
    return { query: mk(sql), exec: async (q) => { await sql.unsafe(q); }, tx: (fn) => sql.begin((t) => fn(mk(t as unknown as typeof sql))) as Promise<never> };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.join(process.cwd(), "data", "pglite");
  const pg = new PGlite(dir);
  const mk = (c: { query: (q: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }): Q => async (q, p = []) => (await c.query(q, p)).rows as Record<string, unknown>[];
  return { query: mk(pg), exec: async (q) => { await pg.exec(q); }, tx: (fn) => pg.transaction((t) => fn(mk(t))) };
}

async function conn(): Promise<Conn> {
  if (!g.__cfConn) g.__cfConn = (async () => { const c = await connect(); await ensureSchema(c); return c; })();
  return g.__cfConn;
}

// ---------- schema ----------
const META = `source text not null default 'original', created_by text, updated_at text`;
const DATASET_DDL = `
create table if not exists event (event_name text primary key, history_start text, history_end text, event_starts_at text, event_ends_at text, timezone text, currency text, fictional boolean);
create table if not exists targets (effective_at text primary key, qualified_brands_goal int, confirmed_partnerships_goal int, target_version text);
create table if not exists team (owner_id text primary key, owner_name text);
create table if not exists brands (brand_id text primary key, brand_name text, industry text, owner_name text, owner_id text, created_at text, ${META});
create table if not exists sponsor_contacts (contact_id text primary key, contact_name text, job_title text, brand_name text, brand_id text, created_at text, do_not_contact boolean default false, ${META});
create table if not exists sponsor_campaigns (sponsor_campaign_id text primary key, campaign_name text, channel text, objective text, audience text, owner_name text, owner_id text, planned_start_at text, planned_end_at text, created_at text, ${META});
create table if not exists sponsor_interactions (interaction_id text primary key, brand_name text, contact_name text, campaign_name text, channel text, event_type text, outcome text, summary text, occurred_at text, attempt_id text, origin_interaction_id text, brand_id text, contact_id text, sponsor_campaign_id text, owner_id text, ${META});
create table if not exists brand_qualification (history_id text primary key, brand_name text, qualification_status text, reason text, source_campaign_name text, effective_at text, brand_id text, sponsor_campaign_id text, ${META});
create table if not exists partner_opportunities (opportunity_id text primary key, opportunity_name text, brand_name text, primary_contact_name text, originating_campaign_name text, support_type text, created_at text, brand_id text, primary_contact_id text, sponsor_campaign_id text, ${META});
create table if not exists opportunity_history (history_id text primary key, opportunity_name text, brand_name text, stage text, proposed_value_inr bigint, confirmed_value_inr bigint, owner_name text, effective_at text, opportunity_id text, brand_id text, owner_id text, note text, ${META});
create table if not exists sponsor_activations (activation_id text primary key, brand_name text, opportunity_name text, attendee_campaign_name text, activation_note text, linked_at text, brand_id text, opportunity_id text, attendee_campaign_id text, ${META});
`;
const APP_DDL = `
create table if not exists users (user_id text primary key, email text unique, name text, role text, owner_id text, password text);
create table if not exists interaction_details (interaction_id text primary key, sentiment text, notes text, follow_up_needed boolean, next_contact_date text, next_action text, budget_mentioned_inr bigint, interest_areas text, decision_maker_involved boolean, objections text);
create table if not exists tasks (task_id text primary key, title text, description text, linked_type text, linked_id text, contact_id text, owner_id text, due_date text, priority text, status text, source text, created_by text, created_at text, completed_at text);
create table if not exists task_comments (comment_id text primary key, task_id text, author_id text, text text, created_at text, kind text default 'comment');
create table if not exists campaign_decisions (decision_id text primary key, sponsor_campaign_id text, decision text, reason text, flag_at_time text, decided_by text, decided_at text);
create table if not exists campaign_status (sponsor_campaign_id text primary key, status text, updated_by text, updated_at text);
create table if not exists deal_notes (note_id text primary key, opportunity_id text, author_id text, text text, created_at text);
create table if not exists dismissed_items (item_key text, user_id text, reason text, dismissed_at text, primary key (item_key, user_id));
create table if not exists settings (key text primary key, value text);
create table if not exists chat_log (message_id text primary key, user_id text, role text, content text, tool_calls text, created_at text);
create table if not exists meta (key text primary key, value text);
`;

export const SEED_TABLES: [string, string][] = [
  ["event", "event"], ["targets", "targets"], ["team", "team"], ["brands", "brands"], ["sponsor_contacts", "sponsor_contacts"],
  ["sponsor_campaigns", "sponsor_campaigns"], ["sponsor_interactions", "sponsor_interactions"], ["brand_qualification", "brand_qualification"],
  ["partner_opportunities", "partner_opportunities"], ["opportunity_history", "opportunity_history"], ["sponsor_activations", "sponsor_activations"],
];
const APP_TABLES = ["interaction_details", "tasks", "task_comments", "campaign_decisions", "campaign_status", "deal_notes", "dismissed_items", "chat_log"];

export const DEMO_USERS = [
  { user_id: "U01", email: "riya@campusfest.in", name: "Riya Kapoor", role: "member", owner_id: "T01" },
  { user_id: "U02", email: "kabir@campusfest.in", name: "Kabir Shah", role: "member", owner_id: "T02" },
  { user_id: "U03", email: "meera@campusfest.in", name: "Meera Iyer", role: "member", owner_id: "T03" },
  { user_id: "U05", email: "nisha@campusfest.in", name: "Nisha Rao", role: "member", owner_id: "T05" },
  { user_id: "U00", email: "devansh@campusfest.in", name: "Devansh Agrawal", role: "lead", owner_id: null },
];
export const DEMO_PASSWORD = "campusfest";
const DEFAULT_SETTINGS = { stall_days: "10", hot_lead_days: "3", overload_factor: "1.5", min_finished_deals: "5" };

function seedRows(table: string): Record<string, unknown>[] {
  // Frozen original copy = the cleaned JSON files in data/seed (generated by scripts/clean_dataset.py).
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "seed", `${table}.json`), "utf8"));
}

async function insertRows(q: Q, table: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const chunk = 200;
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    const params: unknown[] = [];
    const values = part.map((r) => `(${cols.map((c) => { params.push(r[c] ?? null); return `$${params.length}`; }).join(",")})`).join(",");
    await q(`insert into ${table} (${cols.map((c) => `"${c}"`).join(",")}) values ${values}`, params);
  }
}

async function seedAll(q: Q) {
  for (const [table, file] of SEED_TABLES) await insertRows(q, table, seedRows(file));
}

async function ensureSchema(c: Conn) {
  await c.exec(DATASET_DDL);
  await c.exec(APP_DDL);
  // Contact details captured in the app (not in the source dataset)
  await c.exec(`alter table sponsor_contacts add column if not exists phone text; alter table sponsor_contacts add column if not exists email text; alter table sponsor_contacts add column if not exists linkedin text; alter table sponsor_contacts add column if not exists other_details text;`);
  await c.query(`update users set name='Devansh Agrawal', email='devansh@campusfest.in' where user_id='U00'`);
  const seeded = await c.query(`select value from meta where key='seeded'`);
  if (seeded.length) return;
  await c.tx(async (q) => {
    await seedAll(q);
    for (const u of DEMO_USERS) await q(`insert into users values ($1,$2,$3,$4,$5,$6) on conflict do nothing`, [u.user_id, u.email, u.name, u.role, u.owner_id, DEMO_PASSWORD]);
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) await q(`insert into settings values ($1,$2) on conflict do nothing`, [k, v]);
    await q(`insert into meta values ('seeded', $1)`, [new Date().toISOString()]);
  });
}

// Reset: drop user rows, restore every original row from the frozen copy, clear app tables (keep users + settings).
export async function resetToOriginal() {
  const c = await conn();
  await c.tx(async (q) => {
    for (const [table] of [...SEED_TABLES].reverse()) await q(`delete from ${table}`);
    for (const t of APP_TABLES) await q(`delete from ${t}`);
    await seedAll(q);
  });
  await bump();
}

// ---------- version counter so clients can poll cheaply ----------
export async function bump() {
  await (await conn()).query(`insert into meta values ('version','1') on conflict (key) do update set value = (meta.value::int + 1)::text`);
}
export async function getVersion() {
  const r = await (await conn()).query(`select value from meta where key='version'`);
  return Number(r[0]?.value ?? 0);
}

export async function query(sql: string, params: unknown[] = []) { return (await conn()).query(sql, params); }
export async function tx<T>(fn: (q: Q) => Promise<T>) { const r = await (await conn()).tx(fn); await bump(); return r; }

const num = (v: unknown) => (v == null ? null : Number(v));

export async function loadDB(): Promise<DB> {
  const c = await conn();
  const all = async (t: string, order = "") => c.query(`select * from ${t} ${order}`);
  const [event, targets, team, brands, contacts, campaigns, interactions, qualification, opportunities, oppHistory, activations, users, details, tasks, comments, decisions, cstatus, notes, dismissed, settings] = await Promise.all([
    all("event"), all("targets", "order by effective_at"), all("team", "order by owner_id"), all("brands"), all("sponsor_contacts"), all("sponsor_campaigns", "order by sponsor_campaign_id"),
    all("sponsor_interactions"), all("brand_qualification"), all("partner_opportunities"), all("opportunity_history"), all("sponsor_activations"),
    c.query("select user_id,email,name,role,owner_id from users order by user_id"), all("interaction_details"), all("tasks", "order by created_at"), all("task_comments", "order by created_at"),
    all("campaign_decisions"), all("campaign_status"), all("deal_notes", "order by created_at"), all("dismissed_items"), all("settings"),
  ]);
  const st = Object.fromEntries(settings.map((r) => [r.key, Number(r.value)]));
  return {
    event: event[0] as never, targets: targets.map((t) => ({ ...t, qualified_brands_goal: Number(t.qualified_brands_goal), confirmed_partnerships_goal: Number(t.confirmed_partnerships_goal) })) as never,
    team: team as never, brands: brands as never, contacts: contacts as never, campaigns: campaigns as never, interactions: interactions as never,
    qualification: qualification as never, opportunities: opportunities as never,
    oppHistory: oppHistory.map((h) => ({ ...h, proposed_value_inr: num(h.proposed_value_inr), confirmed_value_inr: num(h.confirmed_value_inr) })) as never,
    activations: activations as never, users: users as never,
    interactionDetails: details.map((d) => ({ ...d, budget_mentioned_inr: num(d.budget_mentioned_inr) })) as never,
    tasks: tasks as never, taskComments: comments as never, decisions: decisions as never, campaignStatus: cstatus as never, dealNotes: notes as never, dismissed: dismissed as never,
    settings: { stall_days: st.stall_days ?? 10, hot_lead_days: st.hot_lead_days ?? 3, overload_factor: st.overload_factor ?? 1.5, min_finished_deals: st.min_finished_deals ?? 5 },
  };
}
