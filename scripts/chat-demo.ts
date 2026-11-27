// Runs the spec 13.4 demo conversation against the live /api/chat (needs dev server + cookie file path argv[2]).
import fs from "fs";
const cookie = fs.readFileSync(process.argv[2], "utf8").split("\n").filter((l) => l.includes("cf_session")).map((l) => { const p = l.split("\t"); return `${p[5]}=${p[6]}`; })[0];
const base = "http://localhost:3000";
const msgs: { role: string; content: string }[] = [];
async function ask(q: string) {
  msgs.push({ role: "user", content: q });
  const r = await fetch(`${base}/api/chat`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ messages: msgs, asOf: "2025-04-11" }) });
  const j = await r.json();
  msgs.push({ role: "assistant", content: j.reply });
  console.log(`\n### USER: ${q}\n${j.reply}\n[tools: ${j.tools?.join(", ")}]\n[evidence: ${j.evidence?.join(" | ")}]`);
  if (j.drafts?.length) console.log("[DRAFTS]", JSON.stringify(j.drafts.map((d: any) => ({ action: d.action, payload: d.payload, warnings: d.warnings }))));
  return j;
}
(async () => {
  for (const q of (process.argv[3] ?? "").split("||").filter(Boolean)) await ask(q);
})();
