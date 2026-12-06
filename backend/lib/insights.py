"""Financial insights — every figure here is a programmed calculation over the worker's own records.
AI is only used afterwards (lib/ai.summarize_insights) to explain these numbers in plain language."""

import json
from collections import defaultdict

from lib.recon import _months, _src, earnings_of, in_fy
from models.schemas import Discrepancy, Forecast, Insights, MonthInsight, PlatformInsight

FORECAST_METHOD = ("Estimate = average earnings of the last {n} month(s) with records ({months}); range = lowest to "
                   "highest of those months. Records are assigned to the month their period starts. This is an "
                   "estimate from past records only, not a prediction or guarantee of future income.")


def _rate(ded: float, base: float) -> float | None:
    return round(ded / base, 4) if base > 0 else None


def build_insights(recs_all: list[dict], fy: str, exclude: set[str], disc: list[Discrepancy]) -> Insights:
    in_year = [r for r in recs_all if in_fy(r, fy)]
    recs = [r for r in in_year if r["id"] not in exclude]
    m: dict[str, dict] = defaultdict(lambda: dict(e=0.0, p=0.0, d=0.0, base=0.0, days=0, n=0, conf=0.0,
                                                  plat=defaultdict(float), src=[]))
    pl: dict[str, dict] = defaultdict(lambda: dict(e=0.0, d=0.0, base=0.0, days=0, n=0))
    for r in recs:
        e = earnings_of(r)
        x = m[r["period_start"][:7]]
        x["e"] += e
        x["p"] += r.get("net_payout", 0)
        x["d"] += r["deductions"]
        x["base"] += r["gross_earnings"] + r["incentives"]
        x["days"] += r.get("active_days", 0)
        x["n"] += 1
        x["conf"] += e if r["status"] in ("worker_confirmed", "officially_verified") else 0
        x["plat"][r["platform"]] += e
        x["src"].append(_src(r))
        y = pl[r["platform"]]
        y["e"] += e
        y["d"] += r["deductions"]
        y["base"] += r["gross_earnings"] + r["incentives"]
        y["days"] += r.get("active_days", 0)
        y["n"] += 1

    months: list[MonthInsight] = []
    prev: MonthInsight | None = None
    for key in sorted(m):
        x = m[key]
        mi = MonthInsight(
            month=key, earnings=round(x["e"], 2), net_payout=round(x["p"], 2), deductions=round(x["d"], 2),
            deduction_rate=_rate(x["d"], x["base"]),
            change_pct=round((x["e"] - prev.earnings) / prev.earnings * 100, 1) if prev and prev.earnings > 0 else None,
            prev_month=prev.month if prev else None,
            top_platform=max(x["plat"], key=x["plat"].get) if x["plat"] else "",
            active_days=x["days"], records=x["n"],
            confirmed_share=round(x["conf"] / x["e"], 3) if x["e"] > 0 else 0, sources=x["src"],
        )
        months.append(mi)
        prev = mi

    total = sum(y["e"] for y in pl.values())
    platforms = sorted([PlatformInsight(
        platform=k, earnings=round(y["e"], 2), share_pct=round(y["e"] / total * 100, 1) if total > 0 else 0,
        per_active_day=round(y["e"] / y["days"], 2) if y["days"] else None,
        deduction_rate=_rate(y["d"], y["base"]), records=y["n"]) for k, y in pl.items()], key=lambda p: -p.earnings)

    forecast = None
    basis = [mi for mi in months if mi.earnings > 0][-3:]
    if len(basis) >= 2:
        vals = [b.earnings for b in basis]
        avg = sum(vals) / len(vals)
        spread = (max(vals) - min(vals)) / avg if avg else 1
        conf = "high" if len(vals) >= 3 and spread <= 0.2 else "medium" if len(vals) >= 3 or spread <= 0.35 else "low"
        nxt = _months(months[-1].month + "-01", "9999-12-01")[1]
        names = [b.month for b in basis]
        forecast = Forecast(month=nxt, estimate=round(avg), low=round(min(vals)), high=round(max(vals)),
                            basis_months=names, confidence=conf,
                            method=FORECAST_METHOD.format(n=len(vals), months=", ".join(names)))

    ids = {r["id"] for r in in_year}
    scoped = [d for d in disc if d.status == "open" and (set(d.record_ids) & ids or
                                                          (not d.record_ids and in_fy({"period_start": d.period + "-01"}, fy)))]
    return Insights(fy=fy, months=months, platforms=platforms, forecast=forecast,
                    unusual_deductions=sum(d.type == "unusual_deduction" for d in scoped),
                    open_findings=len(scoped), excluded_duplicates=len(in_year) - len(recs))


def facts_for_ai(ins: Insights, disc: list[Discrepancy], is_sample: bool) -> str:
    """Compact, deterministic facts handed to the model; the summary may only restate these."""
    def r(v: float) -> int:  # whole rupees for the model; the UI shows the exact figures
        return int(round(v))
    return json.dumps({
        "workspace": "SAMPLE (fictional demo data)" if is_sample else "worker's own records",
        "financial_year": ins.fy,
        "months": [{"month": x.month, "earnings": r(x.earnings), "net_payout": r(x.net_payout), "deductions": r(x.deductions),
                    "deduction_rate_pct": round(x.deduction_rate * 100, 1) if x.deduction_rate is not None else None,
                    "change_pct_vs_prev": x.change_pct, "prev_month": x.prev_month, "top_platform": x.top_platform,
                    "reviewed_by_worker_pct": round(x.confirmed_share * 100), "sources": x.sources} for x in ins.months],
        "platforms": [{**p.model_dump(), "earnings": r(p.earnings),
                       "per_active_day": r(p.per_active_day) if p.per_active_day is not None else None} for p in ins.platforms],
        "forecast_ESTIMATE_ONLY": ({**ins.forecast.model_dump(), "estimate": r(ins.forecast.estimate), "low": r(ins.forecast.low),
                                    "high": r(ins.forecast.high)} if ins.forecast else None),
        "open_findings": [{"type": d.type, "title": d.title, "platform": d.platform, "period": d.period,
                           "calculation": d.calculation, "sources": d.sources} for d in disc if d.status == "open"],
        "duplicates_counted_once": ins.excluded_duplicates,
    }, ensure_ascii=False, sort_keys=True)
