"""Fictional, clearly-labelled sample workspace. Stored with workspace="sample" and
is_sample=True so it can never mix with a worker's genuine records."""

import asyncio

from pymongo.errors import DuplicateKeyError

from lib.db import db
from models.schemas import FieldConfidence, Notification, WorkRecord, new_id, now_utc

SAMPLE_DOCS = [
    ("SAMPLE_PlatformA_Statement_Q1.pdf", "Platform A (Sample)"),
    ("SAMPLE_PlatformB_Earnings_AprMay.pdf", "Platform B (Sample)"),
    ("SAMPLE_PlatformC_Payouts.csv", "Platform C (Sample)"),
]

# platform idx, start, end, gross, incentives, deductions, net payout, days, tasks, status, page
SAMPLE_ROWS = [
    (0, "2025-04-01", "2025-04-30", 3600, 500, 100, 4000, 22, 180, "worker_confirmed", 1),
    (0, "2025-05-01", "2025-05-31", 3600, 500, 100, 4000, 21, 172, "worker_confirmed", 2),
    (0, "2025-06-01", "2025-06-30", 3600, 500, 100, 4000, 23, 176, "ai_extracted", 3),
    (1, "2025-04-01", "2025-04-30", 4000, 500, 0, 4500, 18, 64, "worker_confirmed", 1),
    # Illustrative ₹800 difference: earnings summary 4,000 vs payout 3,200.
    (1, "2025-05-01", "2025-05-31", 3600, 800, 400, 3200, 17, 58, "ai_extracted", 2),
    (2, "2025-05-01", "2025-05-31", 2800, 300, 100, 3000, 12, 41, "worker_confirmed", 1),
    (2, "2025-06-01", "2025-06-30", 2400, 200, 100, 2500, 10, 35, "ai_extracted", 1),
]


async def ensure_sample(user_id: str) -> None:
    scope = {"user_id": user_id, "workspace": "sample"}
    if await db.documents.count_documents(scope, limit=1):
        return
    # Atomic claim: concurrent first requests (dashboard + notifications) must seed only once.
    try:
        await db.sample_seeds.insert_one({"user_id": user_id, "seeded_at": now_utc()})
    except DuplicateKeyError:
        for _ in range(20):  # another request is seeding — wait briefly so we don't show partial data
            if await db.records.count_documents(scope) >= len(SAMPLE_ROWS):
                return
            await asyncio.sleep(0.15)
        return
    doc_ids = []
    for filename, platform in SAMPLE_DOCS:
        did = new_id()
        doc_ids.append((did, filename, platform))
        await db.documents.insert_one({
            "id": did, **scope, "filename": filename,
            "mime_type": "text/csv" if filename.endswith(".csv") else "application/pdf",
            "size_bytes": 0, "status": "extracted", "pages": 3 if "Q1" in filename else 2,
            "platform_detected": platform, "overall_confidence": 0.93,
            "extraction_notes": "SAMPLE DATA — fictional statement used for demonstration only.",
            "error": None, "file_id": None, "is_sample": True, "uploaded_at": now_utc(),
        })
    for (pi, start, end, gross, inc, ded, net, days, tasks, status, page) in SAMPLE_ROWS:
        did, filename, platform = doc_ids[pi]
        rec = WorkRecord(
            user_id=user_id, workspace="sample", document_id=did, source_filename=filename,
            source_page=page, source_excerpt=f"Sample statement line for {start[:7]}",
            platform=platform, period_start=start, period_end=end, gross_earnings=gross,
            incentives=inc, deductions=ded, net_payout=net, active_days=days, tasks_completed=tasks,
            confidence=FieldConfidence(platform=0.98, period=0.95, gross_earnings=0.94,
                                       incentives=0.88, deductions=0.86, net_payout=0.96),
            status=status, is_sample=True,
            confirmed_at=now_utc() if status == "worker_confirmed" else None,
        )
        await db.records.insert_one(rec.model_dump())
    await db.notifications.insert_one(Notification(
        user_id=user_id, workspace="sample", kind="warning",
        title="Sample: possible ₹800 earnings difference",
        body="Platform B (Sample) May 2025 payout is ₹800 lower than the earnings summary. Review it in Reconciliation.",
        link="/app/reconciliation",
    ).model_dump())
    await db.notifications.insert_one(Notification(
        user_id=user_id, workspace="sample", kind="info",
        title="Sample workspace ready",
        body="This fictional workspace shows how KaamKavach organises records from 3 platforms (₹26,000 total).",
        link="/app",
    ).model_dump())


async def reset_sample(user_id: str) -> None:
    scope = {"user_id": user_id, "workspace": "sample"}
    for col in ("documents", "records", "notifications", "discrepancy_reviews", "chat_messages", "passports"):
        await db[col].delete_many(scope)
    await db.sample_seeds.delete_one({"user_id": user_id})
    await ensure_sample(user_id)
