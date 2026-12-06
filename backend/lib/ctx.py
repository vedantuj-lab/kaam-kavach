"""Request context: signed-in user + which workspace (real records vs. labelled sample)."""

from dataclasses import dataclass
from datetime import timezone
from typing import Literal

from fastapi import Depends, Query

from clerk_auth import require_user
from lib.sample import ensure_sample


@dataclass
class Ctx:
    user_id: str
    ws: Literal["real", "sample"]

    @property
    def scope(self) -> dict:
        return {"user_id": self.user_id, "workspace": self.ws}


async def get_ctx(
    ws: Literal["real", "sample"] = Query("real"),
    user: dict = Depends(require_user),
) -> Ctx:
    if ws == "sample":
        await ensure_sample(user["user_id"])
    return Ctx(user_id=user["user_id"], ws=ws)


def aware(dt):
    """Motor returns naive UTC datetimes; normalise so they serialise with an offset."""
    if dt is not None and getattr(dt, "tzinfo", None) is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def clean(doc: dict) -> dict:
    doc.pop("_id", None)
    for k in ("created_at", "confirmed_at", "uploaded_at"):
        if k in doc:
            doc[k] = aware(doc[k])
    return doc
