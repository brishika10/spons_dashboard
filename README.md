# CampusFest Growth Center — Sponsorship Command Center

Submission for the RISA Labs Growth APM assignment, **Challenge B: Sponsorship Growth**: CampusFest 2025, Mumbai.

**Live app:** _add Vercel link here_ · **Demo password for every account:** `campusfest`

| Account | Email | Role |
|---|---|---|
| Riya Kapoor (T01) | riya@campusfest.in | Member |
| Kabir Shah (T02) | kabir@campusfest.in | Member |
| Meera Iyer (T03) | meera@campusfest.in | Member |
| Nisha Rao (T05) | nisha@campusfest.in | Member |
| Team Lead | lead@campusfest.in | Lead (can reassign and reset data) |

The login page has one-click buttons for each account.

---

## 1. What it does

| Requirement | Where |
|---|---|
| **Measure:** funnel, KPIs, targets vs actuals, conversion, projection | **Overview**: *Performance* tab (KPIs, funnel, pace, trend) and *Live sponsors* tab (confirmed sponsors, live feed, funding by industry and campaign, lost deals) |
| **Diagnose:** strong and weak campaigns, bottlenecks, trends | Overview funnel ("biggest drop"), **Campaigns** list and detail, owner and industry breakdowns |
| **Decide:** prioritise, reallocate, scale / change / stop | **Needs Attention**: ranked items, campaign flags, team workload, "where to put effort", recorded decisions |
| **Manage:** campaigns, tasks, owners, deadlines | **My Work**, **Tasks** (list, board, calendar), **Pipeline** (stage strip + editable deal table), **Brands**, 4 data-entry forms |
| **AI copilot** | **Ask AI** panel on every page |

The spec's separate Live Sponsor Tracker was merged into Overview as a tab, because both showed the same headline numbers.

Every number is computed for a selectable **as-of date** (end of day IST, 15 Jan to 20 Apr 2025). Records dated after it are ignored.

## 2. Data: sources, cleaning, facts vs assumptions

**Source:** `Sponsor Dataset.xlsx` (provided, fictional, included in this repo), 11 sheets. `scripts/clean_dataset.py` converts it to `data/seed/*.json`. That JSON is the **frozen original copy**: it is loaded on first start, and *Reset to original data* reloads it.

Cleaning rules (all from the dataset's own Read-me sheet):
- **Exact duplicates removed by stable ID:** 3 interactions, 1 qualification row, 2 opportunity-history rows. No ID repeated with different content, which the script checks.
- **History tables are full-state versions.** The latest version on or before the as-of date is used per brand and per deal. Versions are never summed.
- **Funnels count distinct brands.** Repeat outreach is not a new brand. A positive reply is not qualification.
- **Deal metrics by campaign use the deal's originating campaign.** Deal owner comes from the latest history row; brand owner comes from the brands sheet.
- **Edge case O006** (Cobalt Learning): confirmed on 25 Feb, withdrawn on 20 Mar. It counts as confirmed only before 20 Mar and is shown as "Reverted" afterwards.

**Not in the data.** The app shows "Not in data" for these and never estimates them:
- cash received (confirmed value is a reported amount)
- spend, budget or ROI
- loss reasons
- causal effect of activations on attendance

**Assumptions** (labelled in the UI):
- New records are stamped with the selected as-of date plus the current IST time, so the app can be used "as of" any day in the data.
- Overdue and due-today are relative to the as-of date.

### Check values (as of 11 Apr 2025, original data). Verified by `scripts/check-calc.ts` and `scripts/verify_checks.py`

| Metric | Value |
|---|---|
| Qualified brands | 60 (goal 55, 109%) |
| Confirmed partnerships | 24 (goal 28, 86%, gap 4) |
| Confirmed value | Rs 22,40,000 (avg deal Rs 93,333) |
| Open deals | 26, **Rs 14,40,000** |
| Lost / withdrawn | 7 / 1 |
| Win rate | 75% (24 of 32) |
| Confirmed / deals by campaign | Warm Intros 8/9, Creator Referrals 9/9, Interest Form 7/7, Discovery Email 0/11, LinkedIn 0/12, Revival 0/10 |
| Median days to confirm | 10 |
| Targets on 14 Mar / 15 Mar | 40 / 20, then 55 / 28 |

> The working spec listed open pipeline as Rs 15,20,000. Summing the latest proposed values of the 26 open deals gives **Rs 14,40,000**. The app uses the computed value.

## 3. Calculations (one shared layer)

`src/lib/calc.ts` is the only place metrics are computed. Pages and the chatbot call the same functions, so their numbers always match. Each card's ⓘ tooltip shows its formula.

- **Win rate** = confirmed / (confirmed + lost + withdrawn)
- **Reply rate** = brands replied (or web inbound) / brands reached
- **Required pace** = gap / (days to 12 Apr ÷ 7)
- **Current pace** = confirmations in the last 14 days ÷ 2
- **Stalled deal:** open, with more than `stall_days` (10, the median days to confirm) days in its current stage
- **Hot lead not followed up:** the brand's latest reply is positive, no meeting was booked after it, and it is older than `hot_lead_days` (3)
- **Projection** = confirmed + Σ over open deals of the source campaign's confirmation rate

All thresholds are stored in a `settings` table, and the lead can edit them.

**Deliberate deviations from the first spec draft**, both found by testing against the data:
1. **Campaign flags judge "Too early" and "Stop" on *deals opened*, not finished.** Most deals are still open. Under the finished-only rule, Brand Leader LinkedIn (12 deals, 0 won, only 3 finished) showed as "Too early" and was hidden. Check order: Too early → Stop (review) → Change → Scale.
2. **Projection for low-data campaigns** (fewer than 5 finished deals) uses the campaign's own confirmed ÷ deals opened, not the 75% team win rate. Using the team rate projected 43 partnerships from campaigns that have never won a deal. The corrected projection is 24 against the goal of 28, and the card is labelled "low data".
3. **The trend is two aligned charts** (count vs goal, and value), not one dual-axis chart, so the two scales can't be misread.

## 4. AI Growth Analyst

`src/app/api/chat/route.ts` and `src/lib/chatTools.ts` use the OpenAI chat API with function calling (default model `gpt-4.1-mini`).

**How it stays grounded:**
- **18 tools.** Read tools: `get_kpis`, `get_funnel`, `get_breakdown`, `list_deals`, `get_deal`, `list_brands`, `get_brand_timeline`, `list_tasks`, `get_attention_items`, `get_campaign_flags`, `compare` (two dates), `get_trend`, `search_records`. Draft tools: `create_task`, `log_interaction`, `update_deal_stage`, `record_campaign_decision`.
- **Read tools load the current database** and call the same calc functions as the pages, for the selected as-of date. The first model round is forced to call a tool.
- **Rankings and pace are precomputed in code.** "Weakest campaign" and the pace explanation come from the tools, so the model reports results instead of re-deriving them.
- **Write tools only return drafts.** The panel shows an action card with **Confirm / Edit / Cancel**. Confirm goes through the same `/api/mutate` endpoint, with the same role checks, as the forms. Nothing is saved without a click.
- **Every answer** carries an automatic **Evidence** line listing the tools and data used. The prompt asks for "Data" vs "Assumption" labels and links to records.
- **The prompt lists what is not in the data** (cash, spend/ROI, loss reasons, activation impact). The bot says so and offers the nearest answerable figure.
- **Follow-ups work.** The conversation history is sent each turn, and the panel keeps it while you change pages.

**Demo workflow, tested on live data (spec 13.4):**
1. "Are we on track?" → 24 of 28 (86%), gap 4, required vs current pace.
2. "Which campaign is weakest?" → Brand Leader LinkedIn: 12 deals, 0 won, Stop (review).
3. "What should we do?" → scale Warm Intros, Creator Referrals and the Interest Form; push the named stalled negotiating deals.
4. "Create a task for Riya to follow up the negotiating deals by Friday" → a draft card due 11 Apr (a Friday), listing Riya's 4 negotiating deals. Confirm saves it to Tasks and to Riya's My Work.
5. "How much cash have we actually received?" → not in data; confirmed value Rs 22.4L is not cash.
6. Move a deal to confirmed on Pipeline, then ask "How many sponsors now?" → 25.
7. Also tested: "and for Kabir?" (follow-up), ROI per campaign (not in data), and Beardo activation impact (association only).

## 5. Architecture and setup

- **Next.js 15** (App Router, TypeScript, Tailwind) for the UI and API routes.
- **Database: Postgres.** Locally it uses embedded **PGlite** (zero setup, stored in `data/pglite`). In production it uses any hosted Postgres (Neon or Supabase) via `DATABASE_URL`. The schema follows spec section 14: 11 dataset tables keep their source column names, plus `source` / `created_by` / `updated_at`, and there are app tables for users, tasks, comments, decisions, notes, settings and the chat log.
- **Live updates:** after a save, the acting tab refetches at once. Other tabs and users poll a version counter every 4 s.
- **Auth:** demo email and password with an HMAC-signed cookie. Role rules are enforced on the server (`src/lib/mutations.ts`).

```bash
npm install
# .env.local: OPENAI_API_KEY=..., AUTH_SECRET=<random>; optional DATABASE_URL for hosted Postgres
npm run dev          # http://localhost:3000
npx tsx scripts/check-calc.ts 2025-04-11   # prints KPIs/flags/funnel for any date from the seed data
```

**Deploy (Vercel):**
1. Create a free Neon (or Supabase) Postgres and copy its connection string.
2. Import the repo in Vercel (root directory = repo root).
3. Set the environment variables `DATABASE_URL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `AUTH_SECRET`.
4. Deploy. Tables are created and seeded on first request.

## 6. Testing done
- `scripts/check-calc.ts`: every check value in section 2, including the target switch on 14/15 Mar.
- API tests for every write action:
  - Member limits are enforced: a member can't edit others' deals, assign tasks to others, or reset.
  - The lead's confirm changes 24 → 25; reset restores 24.
  - Logging an interaction with a follow-up creates a task for the right owner and date.
- Headless browser pass over all pages (Edge via puppeteer) with 0 console or runtime errors.
- Production build passes.

## 7. Known limitations
- Real-time is polling (4 s), not push. It's fine for a team of five.
- Demo authentication only: plaintext demo passwords and no sign-up.
- "Export summary (PDF)" uses the browser's print-to-PDF.
- New records are dated on the selected as-of date (replay mode). If you edit a deal on an early as-of date, later original history rows still win on later dates, by design of the snapshot rule.
- The chatbot depends on the OpenAI API. Without a key it says so. Answers can vary in wording, but the numbers come from tools.

## 8. Tools used
Next.js 15, React 19, Tailwind 3, Recharts, PGlite and postgres.js, OpenAI Node SDK, marked, SWR. Python and openpyxl for cleaning. Built with Claude Code (AI pair-programming); the specification, metric definitions and the decisions in section 3 were reviewed against the data by the author.
