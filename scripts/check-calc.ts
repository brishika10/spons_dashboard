import fs from "fs";
import { snapshot, attentionItems } from "../src/lib/calc";
const L = (t: string) => JSON.parse(fs.readFileSync(`data/seed/${t}.json`, "utf8"));
const db: any = { event: L("event")[0], targets: L("targets"), team: L("team"), brands: L("brands"), contacts: L("sponsor_contacts"), campaigns: L("sponsor_campaigns"),
  interactions: L("sponsor_interactions"), qualification: L("brand_qualification"), opportunities: L("partner_opportunities"), oppHistory: L("opportunity_history"),
  activations: L("sponsor_activations"), users: [], interactionDetails: [], tasks: [], taskComments: [], decisions: [], campaignStatus: [], dealNotes: [], dismissed: [],
  settings: { stall_days: 10, hot_lead_days: 3, overload_factor: 1.5, min_finished_deals: 5 } };
for (const d of [process.argv[2] ?? "2025-04-11"]) {
  const s = snapshot(db, d);
  console.log(s.kpis);
  console.table(s.campaignRows.map((c) => ({ n: c.campaign_name, reach: c.brands_reached, rr: c.reply_rate?.toFixed(2), deals: c.deals_opened, conf: c.confirmed, fin: c.finished, flag: c.flag })));
  console.table(s.funnel().map((f) => ({ l: f.label, c: f.count, conv: f.conversion?.toFixed(2), big: f.biggest_drop })));
  const a = attentionItems(s); const cnt: any = {}; a.forEach((x) => (cnt[x.type] = (cnt[x.type] ?? 0) + 1)); console.log(cnt);
}
for (const d of ["2025-03-14", "2025-03-15"]) { const k = snapshot(db, d).kpis; console.log(d, k.qualified_goal, k.partnerships_goal); }
