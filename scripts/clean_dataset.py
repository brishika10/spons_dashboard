"""Clean the Sponsor Dataset Excel into JSON seed files.

Usage: python scripts/clean_dataset.py
Reads  : Sponsor Dataset.xlsx
Writes : data/seed/<table>.json and data/seed/cleaning_report.json

Rules (from the dataset "Read me" sheet):
- Drop fully empty rows.
- Deduplicate exact repeats by stable ID (import retries). A repeated ID with a
  DIFFERENT payload is reported, not silently dropped.
- Timestamps are IST; stored as ISO 8601 with +05:30.
"""
import json, os, datetime
from collections import Counter
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "Sponsor Dataset.xlsx")
OUT = os.path.join(ROOT, "data", "seed")

# sheet -> (table name, primary key or None)
SHEETS = {
    "Event": ("event", "event_name"),
    "Targets": ("targets", "effective_at"),
    "Brands": ("brands", "brand_id"),
    "Sponsor contacts": ("sponsor_contacts", "contact_id"),
    "Sponsor campaigns": ("sponsor_campaigns", "sponsor_campaign_id"),
    "Sponsor interactions": ("sponsor_interactions", "interaction_id"),
    "Brand qualification": ("brand_qualification", "history_id"),
    "Partner opportunities": ("partner_opportunities", "opportunity_id"),
    "Opportunity history": ("opportunity_history", "history_id"),
    "Sponsor activations": ("sponsor_activations", "activation_id"),
}


def conv(v):
    if isinstance(v, datetime.datetime):
        return v.strftime("%Y-%m-%dT%H:%M:%S+05:30")
    if isinstance(v, float) and v.is_integer():
        return int(v)
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def main():
    os.makedirs(OUT, exist_ok=True)
    wb = openpyxl.load_workbook(SRC, data_only=True)
    report = {}
    for sheet, (table, key) in SHEETS.items():
        ws = wb[sheet]
        header = [c.value for c in ws[1]]
        rows = []
        for r in ws.iter_rows(min_row=2, values_only=True):
            if all(v is None or v == "" for v in r):
                continue
            rows.append({h: conv(v) for h, v in zip(header, r) if h})
        seen, clean, dup_identical, dup_conflict = {}, [], 0, []
        for row in rows:
            k = row[key]
            if k in seen:
                if seen[k] == row:
                    dup_identical += 1
                else:
                    dup_conflict.append(k)
                continue
            seen[k] = row
            clean.append(row)
        report[table] = {
            "raw_rows": len(rows),
            "clean_rows": len(clean),
            "exact_duplicates_removed": dup_identical,
            "conflicting_duplicate_ids": dup_conflict,
        }
        with open(os.path.join(OUT, f"{table}.json"), "w", encoding="utf-8") as f:
            json.dump(clean, f, ensure_ascii=False, indent=1)

    # Team table derived from owner columns across sheets
    team = {}
    for sheet in ["Brands", "Sponsor campaigns", "Opportunity history"]:
        ws = wb[sheet]
        h = [c.value for c in ws[1]]
        for r in ws.iter_rows(min_row=2, values_only=True):
            d = dict(zip(h, r))
            if d.get("owner_id"):
                team[d["owner_id"]] = d["owner_name"]
    team_rows = [{"owner_id": k, "owner_name": v} for k, v in sorted(team.items())]
    with open(os.path.join(OUT, "team.json"), "w", encoding="utf-8") as f:
        json.dump(team_rows, f, indent=1)
    report["team"] = team_rows

    with open(os.path.join(OUT, "cleaning_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=1)
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
