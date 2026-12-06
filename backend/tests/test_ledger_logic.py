"""Unit tests for the ledger math and reconciliation engine.

These exercise pure functions plus compute_discrepancies() against an in-memory
fake of the two collections it touches — no MongoDB or running server required.
"""

import os
import sys
from pathlib import Path

# lib.db reads MONGO_URL/DB_NAME at import time; point it at a dummy — Motor connects lazily.
os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")
os.environ.setdefault("DB_NAME", "kaamkavach_test")

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest  # noqa: E402

import lib.recon as recon  # noqa: E402
from lib.recon import (build_analytics, compute_discrepancies, duplicate_extras,  # noqa: E402
                       earnings_of, fy_of, in_fy, _months)
from models.schemas import Discrepancy  # noqa: E402

SCOPE = {"user_id": "u1", "workspace": "real"}


def rec(**kw) -> dict:
    base = dict(
        id=kw.pop("id", "r1"), user_id="u1", workspace="real",
        document_id="doc1", source_filename="stmt.pdf", source_page=1,
        platform="SwiftRide", period_start="2025-04-01", period_end="2025-04-30",
        gross_earnings=4000, incentives=500, deductions=100, net_payout=4400,
        active_days=20, tasks_completed=100, status="worker_confirmed",
        worker_edited=False, is_sample=False, notes=None,
    )
    base.update(kw)
    return base


class _Cursor:
    def __init__(self, docs):
        self._docs = docs

    def sort(self, *a, **k):
        return self

    async def to_list(self, n=None):
        return list(self._docs)

    def __aiter__(self):
        async def _gen():
            for d in self._docs:
                yield d
        return _gen()


class _Coll:
    def __init__(self, docs=()):
        self.docs = list(docs)

    def find(self, filt=None, *a, **k):
        # Honour plain equality filters (e.g. {"user_id": ..., "workspace": ...}) like Mongo would.
        filt = filt or {}
        docs = [d for d in self.docs
                if all(d.get(key) == val for key, val in filt.items() if not key.startswith("$"))]
        return _Cursor(docs)


class _FakeDB:
    def __init__(self):
        self.records = _Coll()
        self.discrepancy_reviews = _Coll()


@pytest.fixture
def fake_db(monkeypatch):
    fake = _FakeDB()
    monkeypatch.setattr(recon, "db", fake)
    return fake


# ---------- pure helpers ----------

def test_earnings_of():
    assert earnings_of(rec()) == 4400.0
    assert earnings_of(rec(gross_earnings=100, incentives=50, deductions=25)) == 125.0


def test_fy_of_boundaries():
    assert fy_of("2025-04-01") == "2025-26"   # April starts the Indian FY
    assert fy_of("2026-03-31") == "2025-26"
    assert fy_of("2025-01-15") == "2024-25"


def test_fy_of_bad_date_is_safe():
    assert fy_of("not-a-date") == ""
    assert fy_of("") == ""
    assert in_fy({"period_start": "garbage"}, "2025-26") is False
    assert in_fy({"period_start": "garbage"}, "all") is True


def test_months_crosses_year_boundary():
    assert _months("2024-11-01", "2025-02-01") == ["2024-11", "2024-12", "2025-01", "2025-02"]
    assert _months("bad", "2025-02-01") == []


# ---------- compute_discrepancies ----------

async def test_earnings_difference_detected(fake_db):
    r = rec(net_payout=4000)  # earnings 4400 vs payout 4000 -> diff 400
    out = await compute_discrepancies(SCOPE, [r])
    diffs = [d for d in out if d.type == "earnings_difference"]
    assert len(diffs) == 1
    d = diffs[0]
    assert d.amount == 400.0
    assert d.record_ids == ["r1"]
    assert "₹4,400" in d.calculation and "₹4,000" in d.calculation
    assert d.sources == ["stmt.pdf, page 1"]
    assert d.status == "open"
    assert "not a finding of wrongdoing" in d.explanation


async def test_small_difference_ignored(fake_db):
    r = rec(net_payout=4399.50)  # diff 0.50 < 1 INR threshold
    out = await compute_discrepancies(SCOPE, [r])
    assert not [d for d in out if d.type == "earnings_difference"]


async def test_possible_duplicate_detected(fake_db):
    a = rec(id="r1")
    b = rec(id="r2", document_id="doc2", source_filename="stmt2.pdf")
    out = await compute_discrepancies(SCOPE, [a, b])
    dups = [d for d in out if d.type == "possible_duplicate"]
    assert len(dups) == 1
    assert set(dups[0].record_ids) == {"r1", "r2"}


async def test_same_platform_different_period_not_duplicate(fake_db):
    a = rec(id="r1", period_start="2025-04-01", period_end="2025-04-30")
    b = rec(id="r2", period_start="2025-05-01", period_end="2025-05-31")
    out = await compute_discrepancies(SCOPE, [a, b])
    assert not [d for d in out if d.type == "possible_duplicate"]


async def test_missing_month_gap_detected(fake_db):
    apr = rec(id="r1", period_start="2025-04-01", period_end="2025-04-30")
    jun = rec(id="r2", period_start="2025-06-01", period_end="2025-06-30")
    out = await compute_discrepancies(SCOPE, [apr, jun])
    gaps = [d for d in out if d.type == "possible_missing_record"]
    assert len(gaps) == 1
    assert gaps[0].period == "2025-05"
    assert gaps[0].record_ids == []


async def test_no_gap_for_single_month(fake_db):
    out = await compute_discrepancies(SCOPE, [rec()])
    assert not [d for d in out if d.type == "possible_missing_record"]


async def test_review_status_applied(fake_db):
    r = rec(net_payout=4000)
    out = await compute_discrepancies(SCOPE, [r])
    did = out[0].id
    fake_db.discrepancy_reviews.docs.append(
        {"discrepancy_id": did, "user_id": "u1", "workspace": "real",
         "status": "dismissed", "note": "checked with platform"})
    out2 = await compute_discrepancies(SCOPE, [r])
    assert out2[0].status == "dismissed"
    assert out2[0].resolution_note == "checked with platform"


async def test_review_scoped_to_workspace(fake_db):
    r = rec(net_payout=4000)
    out = await compute_discrepancies(SCOPE, [r])
    did = out[0].id
    # A review saved in the sample workspace must not leak into real records.
    fake_db.discrepancy_reviews.docs.append(
        {"discrepancy_id": did, "user_id": "u1", "workspace": "sample",
         "status": "resolved", "note": None})
    out2 = await compute_discrepancies(SCOPE, [r])
    assert out2[0].status == "open"


# ---------- analytics ----------

def test_build_analytics_totals_and_status_split():
    recs = [
        rec(id="r1", status="worker_confirmed"),
        rec(id="r2", status="ai_extracted", period_start="2025-05-01", period_end="2025-05-31"),
    ]
    a = build_analytics(recs, "all")
    assert a.total_earnings == 8800.0
    assert a.confirmed_earnings == 4400.0
    assert a.pending_earnings == 4400.0
    assert a.record_count == 2
    assert a.available_fys == ["2025-26"]
    assert a.by_platform[0].platform == "SwiftRide"
    assert a.engagement.total_active_days == 40


def test_build_analytics_excludes_duplicates():
    recs = [rec(id="r1"), rec(id="r2", document_id="doc2")]
    dup = Discrepancy(
        id="d1", type="possible_duplicate", title="t", platform="SwiftRide",
        period="2025-04-01 to 2025-04-30", amount=4400, calculation="c",
        explanation="e", record_ids=["r1", "r2"], sources=[], status="open")
    extras = duplicate_extras([dup])
    assert extras == {"r2"}
    a = build_analytics(recs, "all", exclude=extras)
    assert a.total_earnings == 4400.0
    assert a.excluded_duplicates == 1


def test_duplicate_extras_respects_dismissal():
    dup = Discrepancy(
        id="d1", type="possible_duplicate", title="t", platform="p",
        period="x", amount=0, calculation="c", explanation="e",
        record_ids=["r1", "r2"], sources=[], status="dismissed")
    assert duplicate_extras([dup]) == set()
