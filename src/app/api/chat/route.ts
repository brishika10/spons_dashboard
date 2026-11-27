import OpenAI from "openai";
import { currentUser } from "@/lib/auth";
import { loadDB, query } from "@/lib/db";
import { ToolCtx, TOOL_DEFS, runTool, type Draft } from "@/lib/chatTools";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function systemPrompt(asOf: string, user: { name: string; role: string; owner_id: string | null }, page: string | undefined) {
  const day = (n: number) => { const d = new Date(asOf + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return `${d.toISOString().slice(0, 10)} ${d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}`; };
  const wd = day(0).split(" ")[1];
  const calendar = Array.from({ length: 8 }, (_, i) => day(i)).join(", ");
  return `You are "Scout", the embedded sponsorship assistant of CampusFest Growth Center: the sponsorship acquisition command center for CampusFest 2025 (fictional college fest in Mumbai, 12-13 Apr 2025).

CONTEXT
- Selected as-of date: ${asOf} (${wd}), end of day IST. Treat it as "today". Calendar from today: ${calendar}. "By Friday" = the first Friday in that list (today counts). Never compute weekdays yourself; read them from this calendar. Data covers 15 Jan to 20 Apr 2025.
- Signed-in user: ${user.name} (${user.role}${user.owner_id ? `, team id ${user.owner_id}` : ""}). "me/my" = this user.
- Team: Riya Kapoor (T01), Kabir Shah (T02), Meera Iyer (T03), Nisha Rao (T05). The lead (Devansh Agrawal) is an app account, not a person in the data.
${page ? `- User is currently viewing: ${page}` : ""}

RULES
1. Every number must come from a tool result in THIS turn. Call tools first; never answer numbers from memory or earlier turns without re-checking (data may have changed).
2. Do arithmetic only on tool results, and show the formula for any number you derive (e.g. "24 / 28 = 86%").
3. Keep conversation context so follow-ups ("and for Nisha?", "why?") work.
4. When the data cannot answer, say so plainly and name what is missing, then offer what CAN be answered. NOT in the data: cash received / payments / bank receipts (confirmed value is a reported amount, not cash), sponsorship or marketing spend / cost / budget / ROI / CAC, loss or withdrawal reasons (unless a user note exists), causal impact of activations on attendance, hours/effort, anything about other fests, attendee numbers. Never guess these.
5. Separate evidence from assumption. Label lines "**Data:**" (computed from tools) and "**Assumption:**" (your judgment). Never present an assumption as data.
6. Recommendations must cite the numbers and the rule behind them (campaign flags, stall threshold, etc.). Flags are suggestions; people decide.
7. Writes (create_task, log_interaction, update_deal_stage, record_campaign_decision) only create a DRAFT card. Never say something was created/saved; say "I've drafted it — review and click Confirm". For several records, draft several cards or one task listing them.
8. Answer in short sentences. Use a markdown table when comparing 3+ items. Link records as markdown links using the url from tool results, e.g. [Aster Active](/deals/O011) or [Brand Leader LinkedIn](/campaigns/SC03).
9. Money in Indian format with "Rs" (Rs 22,40,000 or Rs 22.4L). Dates like 12 Apr 2025. Percentages to 0 decimals.
10. Do not end with an evidence line; the app adds one automatically from the tools you called.
11. Recommendations ("what should we do?", "what to focus on") need fresh evidence: call get_campaign_flags AND list_deals (stage open or negotiating) and/or get_attention_items, then recommend concrete moves citing numbers: which campaigns to scale or stop (with rule), which specific deals to push (names, values, days in stage).
12. "Which is weakest/best?" → name ONE campaign/owner/deal and justify with numbers; use a table only as support. For campaigns use the "weakest" field from get_campaign_flags (computed in code) rather than ranking yourself. For pace, quote "pace_explanation" from get_kpis.
13. Tasks about several records (e.g. "the negotiating deals"): first call list_deals to get them, then draft ONE task whose description lists each deal name and value (or one task per deal if the user asks).
14. For "not in data" questions still call a tool to offer the nearest answerable figure (e.g. confirmed value from get_kpis) and say why it is not the same thing.
15. Key definitions: confirmed partnership = deal whose latest stage is partner_confirmed; qualified brand = latest qualification status "qualified" (a positive reply is NOT qualification); win rate = confirmed / finished (confirmed+lost+withdrawn); reply rate = brands replied / brands reached; deal metrics by campaign use the deal's originating campaign.`;
}

type Msg = OpenAI.Chat.Completions.ChatCompletionMessageParam;

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });
  if (!process.env.OPENAI_API_KEY) return Response.json({ reply: "The AI copilot is not configured: add OPENAI_API_KEY to .env.local (locally) or the Vercel environment variables, then restart.", drafts: [], evidence: [] });
  const { messages, asOf, page } = (await req.json()) as { messages: { role: "user" | "assistant"; content: string }[]; asOf: string; page?: string };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asOf) ? asOf : "2025-04-11";

  const db = await loadDB();
  const ctx = new ToolCtx(db, date, user);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
  const tools = TOOL_DEFS.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.parameters as unknown as Record<string, unknown> } }));

  const convo: Msg[] = [{ role: "system", content: systemPrompt(date, user, page) }, ...messages.slice(-20).map((m) => ({ role: m.role, content: m.content }) as Msg)];
  const drafts: Draft[] = [];
  const evidence: string[] = [];
  const toolsUsed: string[] = [];

  try {
    for (let round = 0; round < 8; round++) {
      const res = await client.chat.completions.create({ model, messages: convo, tools, temperature: 0.1, tool_choice: round === 0 ? "required" : "auto" });
      const msg = res.choices[0].message;
      if (!msg.tool_calls?.length) {
        const reply = msg.content ?? "";
        const last = messages[messages.length - 1]?.content ?? "";
        await query(`insert into chat_log values ($1,$2,'user',$3,null,$4), ($5,$2,'assistant',$6,$7,$4)`, [`M${Date.now()}u`, user.user_id, last, new Date().toISOString(), `M${Date.now()}a`, reply, JSON.stringify(toolsUsed)]).catch(() => {});
        return Response.json({ reply, drafts, evidence: [...new Set(evidence.filter(Boolean))], tools: toolsUsed });
      }
      convo.push(msg);
      for (const call of msg.tool_calls) {
        if (call.type !== "function") continue;
        let out: unknown;
        try {
          const args = JSON.parse(call.function.arguments || "{}");
          const r = runTool(ctx, call.function.name, args);
          out = r.result;
          if (r.evidence) evidence.push(r.evidence);
          if (r.draft) drafts.push(r.draft);
          toolsUsed.push(call.function.name);
        } catch (e) {
          out = { error: e instanceof Error ? e.message : "tool failed" };
        }
        convo.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(out).slice(0, 60000) });
      }
    }
    return Response.json({ reply: "I could not finish this analysis within the tool-call limit. Try a narrower question.", drafts, evidence, tools: toolsUsed });
  } catch (e) {
    return Response.json({ reply: `AI service error: ${e instanceof Error ? e.message : "unknown"}. Check the OpenAI key and model in your environment.`, drafts: [], evidence: [] });
  }
}
