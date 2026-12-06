"""Personalised work insights — deterministic rules over the worker's real records.

Every insight cites the records/sources behind it. These are observations about the
worker's own documentation, never performance scores, predictions presented as fact,
or eligibility claims."""

from collections import defaultdict

from lib.recon import earnings_of, inr
from models.schemas import Analytics, Discrepancy, Insight


def _month_totals(recs: list[dict]) -> dict[str, float]:
    out: dict[str, float] = defaultdict(float)
    for r in recs:
        out[r["period_start"][:7]] += earnings_of(r)
    return dict(sorted(out.items()))


def _records_in_months(recs: list[dict], months: set[str]) -> list[str]:
    return [r["id"] for r in recs if r["period_start"][:7] in months]


def compute_insights(recs: list[dict], disc: list[Discrepancy], a: Analytics) -> list[Insight]:
    """recs: all scoped record dicts; disc: current discrepancies; a: analytics for fy='all'."""
    if not recs:
        return []
    out: list[Insight] = []

    pending = [r for r in recs if r["status"] == "ai_extracted"]
    if pending:
        out.append(Insight(
            kind="action", title=f"{len(pending)} record(s) await your confirmation",
            body="These were extracted by AI and are not yet counted as confirmed earnings. "
                 "Review them in My Records to strengthen your evidence.",
            record_ids=[r["id"] for r in pending],
            sources=sorted({r.get("source_filename") or "manual entry" for r in pending}),
            confidence="high"))

    open_disc = [d for d in disc if d.status == "open"]
    if open_disc:
        out.append(Insight(
            kind="action", title=f"{len(open_disc)} item(s) need review in Reconciliation",
            body="Possible differences, duplicates, unusual deductions or missing months were found. "
                 "Each shows its calculation and source documents.",
            record_ids=sorted({rid for d in open_disc for rid in d.record_ids}),
            sources=sorted({s for d in open_disc for s in d.sources}),
            confidence="high"))

    months = _month_totals(recs)
    if len(months) >= 2:
        ms = list(months)
        last, prev = ms[-1], ms[-2]
        if months[prev] > 0:
            change = round((months[last] - months[prev]) / months[prev] * 100)
            out.append(Insight(
                kind="trend",
                title=f"Earnings {'+' if change >= 0 else ''}{change}% from {prev} to {last}",
                body=f"{last}: {inr(months[last])} vs {prev}: {inr(months[prev])}, across "
                     f"{len(_records_in_months(recs, {last}))} and {len(_records_in_months(recs, {prev}))} record(s). "
                     "This compares only months you have documents for.",
                record_ids=_records_in_months(recs, {last, prev}),
                sources=sorted({r.get("source_filename") or "manual entry"
                                for r in recs if r["period_start"][:7] in {last, prev}}),
                confidence="high"))

    if a.by_platform:
        top = a.by_platform[0]
        share = top.earnings / a.total_earnings * 100 if a.total_earnings else 0
        second = a.by_platform[1] if len(a.by_platform) > 1 else None
        if share >= 50:
            body = f"{top.platform} accounts for {round(share)}% of your recorded earnings ({inr(top.earnings)})."
        elif second:
            body = (f"{top.platform} leads with {inr(top.earnings)}; {second.platform} follows with "
                    f"{inr(second.earnings)}. Diversifying platforms can stabilise monthly income.")
        else:
            body = f"{top.platform} is your only recorded platform so far ({inr(top.earnings)})."
        top_ids = [r["id"] for r in recs if r["platform"] == top.platform]
        out.append(Insight(kind="comparison", title="Platform-wise earnings",
                           body=body, record_ids=top_ids,
                           sources=sorted({r.get("source_filename") or "manual entry" for r in recs
                                           if r["platform"] == top.platform}),
                           confidence="high"))

    total_base = sum(r.get("gross_earnings", 0) + r.get("incentives", 0) for r in recs)
    total_ded = sum(r.get("deductions", 0) for r in recs)
    if total_base > 0 and total_ded / total_base > 0.10:
        worst = max(recs, key=lambda r: r.get("deductions", 0) / max(r.get("gross_earnings", 0) + r.get("incentives", 0), 1))
        out.append(Insight(
            kind="deduction",
            title=f"Deductions are {round(total_ded / total_base * 100)}% of your earnings",
            body=f"Total deductions {inr(total_ded)} on earnings of {inr(total_base)}. "
                 f"Highest single-record share: {worst['platform']} {worst['period_start']} "
                 f"({round(worst.get('deductions', 0) / max(worst.get('gross_earnings', 0) + worst.get('incentives', 0), 1) * 100)}%). "
                 "Check statements for penalties or adjustments you can query.",
            record_ids=[worst["id"]], sources=[worst.get("source_filename") or "manual entry"],
            confidence="high"))

    if a.excluded_duplicates:
        out.append(Insight(
            kind="gap", title=f"{a.excluded_duplicates} possible duplicate(s) excluded from totals",
            body="Possible duplicates are counted once until you review them in Reconciliation.",
            confidence="high"))

    missing = [d for d in open_disc if d.type == "possible_missing_record"]
    if missing:
        out.append(Insight(
            kind="gap",
            title=f"{len(missing)} month(s) have no statement on record",
            body="A missing statement does not mean you did not work — the document may not be uploaded yet. "
                 "Upload it to complete your evidence.",
            record_ids=sorted({rid for d in missing for rid in d.record_ids}),
            sources=sorted({s for d in missing for s in d.sources}),
            confidence="high"))

    return out


def fallback_summary(insights: list[Insight]) -> str:
    return " ".join(i.title.rstrip(".") + "." for i in insights[:3]) or "No insights yet — add records to get started."
