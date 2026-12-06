"""Smart notifications: turn open reconciliation findings into one notification per item.

Dedupe is by Notification.ref = discrepancy id, so repeated calls never spam the worker.
Called after mutations that change records/documents — never from GET handlers."""

from lib.db import db
from lib.recon import compute_discrepancies
from models.schemas import Notification


async def sync_discrepancy_notifications(scope: dict) -> int:
    """Create a notification for each open discrepancy that doesn't have one yet. Returns count created."""
    created = 0
    for d in await compute_discrepancies(scope):
        if d.status != "open":
            continue
        exists = await db.notifications.find_one({**scope, "ref": d.id}, {"_id": 1})
        if exists:
            continue
        await db.notifications.insert_one(Notification(
            **scope, kind="warning", title=d.title, body=d.calculation[:300],
            link="/app/reconciliation", ref=d.id,
        ).model_dump())
        created += 1
    return created
