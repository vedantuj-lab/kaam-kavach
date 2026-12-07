"""Reconciliation + analytics. Pure calculations over a worker's own records — neutral
language only: differences are 'possible' and never framed as wrongdoing."""

import hashlib
from collections import defaultdict
from datetime import date

from lib.db import db
from models.schemas import (Analytics, CompletenessItem, Discrepancy, EngagementSummary,
                            MonthStat, PlatformStat)


def earnings_of(r: dict) -> float:
    return round(r.get("gross_earnings", 0) + r.get("incentives", 0) - r.get("deductions", 0), 2)


def inr(v: float) -> str:
    return f"₹{v:,.0f}" if float(v).is_integer() else f"₹{v:,.2f}"


def fy_of(day: str) -> str:
    try:
        y, m = int(day[:4]), int(day[5:7])
    except (ValueError, IndexError, TypeError):
        return ""
    start = y if m >= 4 else y - 1
    return f"{start}-{str(start + 1)[2:]}"


def in_fy(r: dict, fy: str) -> bool:
    return fy == "all" or fy_of(r["period_start"]) == fy


def _months(start: str, end: str) -> list[str]:
    try:
        y, m = int(start[:4]), int(start[5:7])
        ey, em = int(end[:4]), int(end[5:7])
    except (ValueError, IndexError, TypeError):
        return []
    out = []
    while (y, m) <= (ey, em):
        out.append(f"{y}-{m:02d}")
        m += 1
        if m == 13:
            y, m = y + 1, 1
    return out


def _src(r: dict) -> str:
    if not r.get("source_filename"):
        return "Manually entered"
    page = f", page {r['source_page']}" if r.get("source_page") else ""
    return f"{r['source_filename']}{page}"


def _key(*parts: str) -> str:
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:16]


async def load_records(scope: dict, fy: str = "all") -> list[dict]:
    recs = await db.records.find(scope, {"_id": 0}).sort("period_start", 1).to_list(5000)
    return [r for r in recs if in_fy(r, fy)]


async def compute_discrepancies(scope: dict, records: list[dict] | None = None) -> list[Discrepancy]:
    recs = records if records is not None else await load_records(scope)
    out: list[Discrepancy] = []

    for r in recs:
        exp = earnings_of(r)
        diff = round(exp - r.get("net_payout", 0), 2)
        if abs(diff) >= 1:
            out.append(Discrepancy(
                id=_key("diff", r["id"], f"{diff:.2f}"), type="earnings_difference",
                title=f"Possible earnings difference of {inr(abs(diff))}",
                platform=r["platform"], period=f"{r['period_start']} to {r['period_end']}",
                amount=abs(diff),
                calculation=(f"Gross {inr(r['gross_earnings'])} + incentives {inr(r['incentives'])} − "
                             f"deductions {inr(r['deductions'])} = {inr(exp)}; reported payout "
                             f"{inr(r['net_payout'])}; difference {inr(abs(diff))}"),
                explanation=("The payout in this document does not match the earnings breakdown. This can "
                             "happen due to timing of incentive credits, adjustments shown elsewhere, or an "
                             "extraction error. Check the source document and, if needed, ask the platform "
                             "for a clarification. This is not a finding of wrongdoing."),
                record_ids=[r["id"]], sources=[_src(r)],
            ))

    groups = defaultdict(list)
    for r in recs:
        groups[(r["platform"].strip().lower(), r["period_start"], r["period_end"])].append(r)
    for (_, start, end), items in groups.items():
        if len(items) < 2:
            continue
        payouts = {round(i["net_payout"]) for i in items}
        if len(payouts) == 1:
            out.append(Discrepancy(
                id=_key("dup", *sorted(i["id"] for i in items)), type="possible_duplicate",
                title=f"Possible duplicate record ({len(items)} copies)",
                platform=items[0]["platform"], period=f"{start} to {end}",
                amount=round(items[0]["net_payout"] * (len(items) - 1), 2),
                calculation=(f"{len(items)} records share platform, period and payout "
                             f"{inr(items[0]['net_payout'])}; counting them all would add "
                             f"{inr(items[0]['net_payout'] * (len(items) - 1))} extra"),
                explanation="The same statement may have been uploaded twice. Keep one copy and delete the others if they are identical.",
                record_ids=[i["id"] for i in items], sources=[_src(i) for i in items],
            ))

    by_platform = defaultdict(set)
    names = {}
    for r in recs:
        p = r["platform"].strip().lower()
        names[p] = r["platform"]
        for mth in _months(r["period_start"][:7] + "-01", r["period_end"][:7] + "-01"):
            by_platform[p].add(mth)
    for p, months in by_platform.items():
        if len(months) < 2:
            continue
        ordered = sorted(months)
        for mth in _months(ordered[0] + "-01", ordered[-1] + "-01"):
            if mth not in months:
                out.append(Discrepancy(
                    id=_key("gap", p, mth), type="possible_missing_record",
                    title=f"Possible missing record for {mth}",
                    platform=names[p], period=mth, amount=0,
                    calculation=f"Records exist from {ordered[0]} to {ordered[-1]} but none cover {mth}",
                    explanation=("A missing statement does not mean you did not work — the document may simply not "
                                 "have been uploaded yet, or the earnings may be reported under a different period. "
                                 "Upload it to complete your record."),
                    record_ids=[], sources=[],
                ))

    # Overlapping periods: same platform, different date ranges that share days (exact duplicates handled above).
    by_p = defaultdict(list)
    for r in recs:
        by_p[r["platform"].strip().lower()].append(r)
    for items in by_p.values():
        items = sorted(items, key=lambda r: (r["period_start"], r["period_end"]))
        for i, a in enumerate(items):
            for b in items[i + 1:]:
                if b["period_start"] > a["period_end"]:
                    break
                if (a["period_start"], a["period_end"]) == (b["period_start"], b["period_end"]):
                    continue
                o_start, o_end = max(a["period_start"], b["period_start"]), min(a["period_end"], b["period_end"])
                days = (date.fromisoformat(o_end) - date.fromisoformat(o_start)).days + 1
                smaller = min(earnings_of(a), earnings_of(b))
                out.append(Discrepancy(
                    id=_key("ovl", *sorted([a["id"], b["id"]])), type="overlapping_period",
                    title=f"Overlapping periods ({days} days)",
                    platform=a["platform"], period=f"{o_start} to {o_end}", amount=0,
                    calculation=(f"Record {a['period_start']} to {a['period_end']} and record {b['period_start']} to "
                                 f"{b['period_end']} share {days} days; if they describe the same work, up to "
                                 f"{inr(smaller)} could be counted twice"),
                    explanation=("Two statements from this platform cover some of the same days. This is common when a "
                                 "weekly and a monthly statement are both uploaded. Check whether they describe the same "
                                 "work; if they do, keep the one you prefer. Overlap alone does not mean anything is wrong."),
                    record_ids=[a["id"], b["id"]], sources=[_src(a), _src(b)],
                ))

    # Unusual deductions: a record's deduction share clearly above the worker's own usual share on that platform.
    for items in by_p.values():
        based = [r for r in items if r["gross_earnings"] + r["incentives"] > 0]
        if len(based) < 3:
            continue
        for r in based:
            base = r["gross_earnings"] + r["incentives"]
            share = r["deductions"] / base
            others = sorted(x["deductions"] / (x["gross_earnings"] + x["incentives"]) for x in based if x is not r)
            mid = len(others) // 2
            usual = others[mid] if len(others) % 2 else (others[mid - 1] + others[mid]) / 2
            if share - usual >= 0.10 and share >= usual * 1.5:
                excess = round(r["deductions"] - usual * base, 2)
                out.append(Discrepancy(
                    id=_key("ded", r["id"], f"{share:.3f}"), type="unusual_deduction",
                    title=f"Deductions higher than usual ({share * 100:.0f}% vs {usual * 100:.0f}%)",
                    platform=r["platform"], period=f"{r['period_start']} to {r['period_end']}", amount=excess,
                    calculation=(f"Deductions {inr(r['deductions'])} ÷ (gross {inr(r['gross_earnings'])} + incentives "
                                 f"{inr(r['incentives'])}) = {share * 100:.1f}%; your usual share on this platform is "
                                 f"{usual * 100:.1f}% (median of {len(others)} other records); about {inr(excess)} above usual"),
                    explanation=("Deductions in this period were clearly higher than your own usual share on this platform. "
                                 "This can come from commission changes, penalties, fuel or equipment charges, or an "
                                 "extraction error. Check the statement and ask the platform for a breakdown if unclear. "
                                 "This is not a finding of wrongdoing."),
                    record_ids=[r["id"]], sources=[_src(r)],
                ))

    # Small samples: with fewer than 3 earning records on a platform there is no baseline to compare
    # against, so fall back to a fixed threshold (deductions >= ₹100 and >20% of gross + incentives).
    thin = {p for p, items in by_p.items()
            if sum(1 for r in items if r["gross_earnings"] + r["incentives"] > 0) < 3}
    for r in recs:
        if r["platform"].strip().lower() not in thin:
            continue
        ded = r.get("deductions", 0)
        base = r.get("gross_earnings", 0) + r.get("incentives", 0)
        if ded >= 100 and base > 0 and ded / base > 0.20:
            pct = round(ded / base * 100)
            out.append(Discrepancy(
                id=_key("dedf", r["id"], f"{ded:.2f}"), type="unusual_deduction",
                title=f"Possible unusually high deductions of {inr(ded)}",
                platform=r["platform"], period=f"{r['period_start']} to {r['period_end']}",
                amount=ded,
                calculation=(f"Deductions {inr(ded)} vs earnings {inr(base)} ({pct}%); "
                             f"threshold is 20% of earnings and at least ₹100"),
                explanation=("This record shows deductions above our review threshold (too few records on this "
                             "platform to compare with your usual share). Platforms sometimes "
                             "deduct commissions, penalties or adjustments that are explained elsewhere in the "
                             "statement. Check the source document — this is not a finding of wrongdoing."),
                record_ids=[r["id"]], sources=[_src(r)],
            ))

    reviews = {r["discrepancy_id"]: r async for r in db.discrepancy_reviews.find(scope, {"_id": 0})}
    for d in out:
        rv = reviews.get(d.id)
        if not rv and d.type == "earnings_difference" and d.record_ids:
            # Reviews saved before difference IDs included the amount keep applying.
            rv = reviews.get(_key("diff", d.record_ids[0]))
        if rv:
            d.status = rv["status"]
            d.resolution_note = rv.get("note")
    return out


METHODOLOGY = [
    "Earnings for a record = gross earnings + incentives − deductions, exactly as extracted from or entered for the worker's own documents.",
    "Total earnings add up every record in the selected financial year (April–March). Confirmed earnings include only records the worker has reviewed and confirmed.",
    "Net payout is the amount the document says was paid out; any gap between earnings and payout is shown in Reconciliation as a possible difference.",
    "If two records look like duplicates (same platform, period and payout), only one copy is counted in totals. Mark it 'Not an issue' in Reconciliation if they are genuinely separate records.",
    "Active days are taken from documents when available; one engagement credit = one recorded active day on a platform.",
    "Reference thresholds (90 days with one aggregator, 120 days across aggregators) are cited from draft rules under the Code on Social Security, 2020 for information only. KaamKavach does not determine or guarantee eligibility for any government benefit.",
    "'Officially Verified' is reserved for records backed by authorised evidence from the platform or a government system; KaamKavach never marks records verified on its own.",
]


def duplicate_extras(discrepancies: list[Discrepancy]) -> set[str]:
    """Extra copies in a 'possible duplicate' group are counted once unless the worker marks it 'Not an issue'."""
    out: set[str] = set()
    for d in discrepancies:
        # Open = not yet reviewed; resolved = worker agreed it is a duplicate. Only "Not an issue" counts every copy.
        if d.type == "possible_duplicate" and d.status != "dismissed":
            out.update(d.record_ids[1:])
    return out


def build_analytics(recs_all: list[dict], fy: str, exclude: set[str] | None = None) -> Analytics:
    fys = sorted({f for f in (fy_of(r["period_start"]) for r in recs_all) if f}, reverse=True)
    exclude = exclude or set()
    in_year = [r for r in recs_all if in_fy(r, fy)]
    recs = [r for r in in_year if r["id"] not in exclude]
    plat: dict[str, dict] = {}
    months: dict[str, dict] = defaultdict(lambda: defaultdict(float))
    m_payout: dict[str, dict] = defaultdict(lambda: defaultdict(float))
    m_days: dict[str, dict] = defaultdict(lambda: defaultdict(int))
    for r in recs:
        e = earnings_of(r)
        conf = r["status"] in ("worker_confirmed", "officially_verified")
        p = plat.setdefault(r["platform"], dict(earnings=0, confirmed=0, payout=0, n=0, days=0, tasks=0))
        p["earnings"] += e
        p["confirmed"] += e if conf else 0
        p["payout"] += r.get("net_payout", 0)
        p["n"] += 1
        p["days"] += r.get("active_days", 0)
        p["tasks"] += r.get("tasks_completed", 0)
        mk = r["period_start"][:7]
        months[mk][r["platform"]] += e
        m_payout[mk][r["platform"]] += r.get("net_payout", 0)
        m_days[mk][r["platform"]] += r.get("active_days", 0)
    total = round(sum(p["earnings"] for p in plat.values()), 2)
    confirmed = round(sum(p["confirmed"] for p in plat.values()), 2)
    conf_days = sum(r.get("active_days", 0) for r in recs if r["status"] != "ai_extracted")
    return Analytics(
        fy=fy, available_fys=fys, total_earnings=total, confirmed_earnings=confirmed,
        pending_earnings=round(total - confirmed, 2),
        total_net_payout=round(sum(p["payout"] for p in plat.values()), 2), record_count=len(recs),
        excluded_duplicates=len(in_year) - len(recs),
        by_platform=sorted([PlatformStat(platform=k, earnings=round(v["earnings"], 2),
                                         confirmed_earnings=round(v["confirmed"], 2),
                                         net_payout=round(v["payout"], 2), records=v["n"],
                                         active_days=v["days"], tasks_completed=v["tasks"])
                            for k, v in plat.items()], key=lambda s: -s.earnings),
        by_month=[MonthStat(month=m, earnings=round(sum(v.values()), 2),
                            by_platform={k: round(x, 2) for k, x in v.items()},
                            payout_by_platform={k: round(x, 2) for k, x in m_payout[m].items()},
                            days_by_platform=dict(m_days[m]))
                  for m, v in sorted(months.items())],
        engagement=EngagementSummary(
            total_active_days=sum(p["days"] for p in plat.values()), confirmed_active_days=conf_days,
            total_tasks=sum(p["tasks"] for p in plat.values()), platforms_engaged=len(plat),
            max_days_single_platform=max([p["days"] for p in plat.values()] or [0]),
            note="Engagement credits summarise recorded active days. They are not a determination of eligibility for any scheme.",
        ),
        methodology=METHODOLOGY,
    )


def completeness(recs: list[dict], docs: int, discrepancies: list[Discrepancy], profile: dict) -> list[CompletenessItem]:
    n = len(recs)
    confirmed = sum(1 for r in recs if r["status"] != "ai_extracted")
    sourced = sum(1 for r in recs if r.get("document_id"))
    gaps = sum(1 for d in discrepancies if d.type == "possible_missing_record" and d.status == "open")
    open_issues = sum(1 for d in discrepancies if d.status == "open")
    prof_fields = sum(1 for k in ("full_name", "city", "work_type") if profile.get(k))
    return [
        CompletenessItem(label="Documents uploaded", score=20 if docs else 0, max=20,
                         hint="Upload at least one platform statement."),
        CompletenessItem(label="Records confirmed", score=round(30 * confirmed / n, 1) if n else 0, max=30,
                         hint=f"{confirmed} of {n} records confirmed by you."),
        CompletenessItem(label="Source-linked records", score=round(15 * sourced / n, 1) if n else 0, max=15,
                         hint="Records linked to an uploaded document."),
        CompletenessItem(label="No missing periods", score=(15 if gaps == 0 else max(0, 15 - 5 * gaps)) if n else 0,
                         max=15, hint=f"{gaps} possible missing month(s)."),
        CompletenessItem(label="Discrepancies reviewed", score=(10 if open_issues == 0 else 0) if n else 0, max=10,
                         hint=f"{open_issues} open item(s) to review."),
        CompletenessItem(label="Profile details", score=round(10 * prof_fields / 3, 1), max=10,
                         hint="Name, city and work type."),
    ]


def today() -> str:
    return date.today().isoformat()
