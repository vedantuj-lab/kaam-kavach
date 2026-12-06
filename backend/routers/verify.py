"""Public Passport authenticity check (reached from the QR code). No login: the unguessable passport ID is the key,
and only a minimal, non-sensitive summary is returned."""

import hashlib
from datetime import datetime, timezone

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

from lib.db import db

router = APIRouter(tags=["verify"])


class PassportSummary(BaseModel):
    worker: str
    is_sample: bool
    fy: str
    language: str
    total_earnings: float
    confirmed_earnings: float
    record_count: int
    platform_count: int
    open_discrepancies: int


class PassportCheck(BaseModel):
    id: str
    created_at: datetime
    summary: PassportSummary


class FileCheck(BaseModel):
    match: bool


async def _get(pid: str) -> dict:
    doc = await db.passports.find_one({"id": pid.upper()[:40]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "No passport with this ID was issued by KaamKavach AI.")
    return doc


@router.get("/verify/{pid}", response_model=PassportCheck)
async def verify_passport(pid: str):
    doc = await _get(pid)
    return PassportCheck(id=doc["id"], created_at=doc["created_at"].replace(tzinfo=timezone.utc), summary=PassportSummary(**doc["summary"]))


@router.post("/verify/{pid}/file", response_model=FileCheck)
async def verify_file(pid: str, file: UploadFile = File(...)):
    doc = await _get(pid)
    data = await file.read(15 * 1024 * 1024 + 1)
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(413, "File too large")
    return FileCheck(match=hashlib.sha256(data).hexdigest() == doc["sha256"])
