import { loadDB } from "../src/lib/db";
import { snapshot } from "../src/lib/calc";
(async () => { const t = Date.now(); const db = await loadDB(); const k = snapshot(db, "2025-04-11").kpis;
  console.log(Date.now() - t, "ms", k.qualified_brands, k.confirmed_partnerships, k.confirmed_value_inr, k.open_deals, k.open_value_inr, db.interactions.length, db.users.length); process.exit(0); })();
