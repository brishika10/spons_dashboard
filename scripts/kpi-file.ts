import fs from "fs"; import { snapshot } from "../src/lib/calc";
const { db } = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); const k = snapshot(db, "2025-04-11").kpis;
console.log("confirmed", k.confirmed_partnerships, k.confirmed_value_inr, "open", k.open_deals, k.open_value_inr, "lost", k.lost, "| tasks", db.tasks.map((t: any) => [t.owner_id, t.due_date, t.source, t.title]), "| user ints", db.interactions.filter((i: any) => i.source === "user").length);
