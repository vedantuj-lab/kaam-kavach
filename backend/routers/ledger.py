"""Universal Work Ledger, reconciliation, analytics, dashboard and Passport PDF."""

import re
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from lib.ctx import Ctx, clean, get_ctx
from lib.db import db
from lib.passport import build_passport
from lib.recon import (build_analytics, completeness, compute_discrepancies, duplicate_extras, earnings_of, in_fy,
                        load_records)
from models.schemas import (Analytics, Dashboard, Discrepancy, DocumentOut, RecordUpdate, ResolveBody,
                            WorkRecord, now_utc)

router = APIRouter(tags=["ledger"])


class ManualRecord(RecordUpdate):
    platform: str
    period_start: str
    period_end: str


@router.get("/records", response_model=list[WorkRecord])
async def list_records(
    ctx: Ctx = Depends(get_ctx),
    q: Optional[str] = None,
    platform: Optional[str] = None,
    status: Optional[str] = None,
    fy: str = "all",
):
    filt: dict = dict(ctx.scope)
    if platform and platform != "all":
        filt["platform"] = platform
    if status and status != "all":
        filt["status"] = status
    if q:
        rx = {"$regex": re.escape(q), "$options": "i"}
        filt["$or"] = [{"platform": rx}, {"source_filename": rx}, {"notes": rx}, {"period_start": rx}]
    recs = await db.records.find(filt, {"_id": 0}).sort("period_start", -1).to_list(5000)
    return [WorkRecord(**clean(r)) for r in recs if in_fy(r, fy)]


@router.post("/records", response_model=WorkRecord)
async def create_record(body: ManualRecord, ctx: Ctx = Depends(get_ctx)):
    rec = WorkRecord(**ctx.scope, **body.model_dump(exclude_none=True), status="worker_confirmed",
                     confirmed_at=now_utc(), is_sample=ctx.ws == "sample")
    await db.records.insert_one(rec.model_dump())
    return rec


async def _rec(ctx: Ctx, rid: str) -> dict:
    r = await db.records.find_one({"id": rid, **ctx.scope}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Record not found")
    return r


@router.get("/records/{rid}", response_model=WorkRecord)
async def get_record(rid: str, ctx: Ctx = Depends(get_ctx)):
    return WorkRecord(**clean(await _rec(ctx, rid)))


@router.patch("/records/{rid}", response_model=WorkRecord)
async def update_record(rid: str, body: RecordUpdate, ctx: Ctx = Depends(get_ctx)):
    await _rec(ctx, rid)
    changes = body.model_dump(exclude_none=True)
    if changes:
        await db.records.update_one({"id": rid, **ctx.scope}, {"$set": {**changes, "worker_edited": True}})
    return await get_record(rid, ctx)


@router.post("/records/{rid}/confirm", response_model=WorkRecord)
async def confirm_record(rid: str, ctx: Ctx = Depends(get_ctx)):
    r = await _rec(ctx, rid)
    if r["status"] == "ai_extracted":
        await db.records.update_one({"id": rid, **ctx.scope},
                                    {"$set": {"status": "worker_confirmed", "confirmed_at": now_utc()}})
    return await get_record(rid, ctx)


@router.delete("/records/{rid}")
async def delete_record(rid: str, ctx: Ctx = Depends(get_ctx)):
    await _rec(ctx, rid)
    await db.records.delete_one({"id": rid, **ctx.scope})
    return {"deleted": True}


@router.get("/discrepancies", response_model=list[Discrepancy])
async def list_discrepancies(ctx: Ctx = Depends(get_ctx)):
    return await compute_discrepancies(ctx.scope)


@router.put("/discrepancies/{did}", response_model=Discrepancy)
async def resolve_discrepancy(did: str, body: ResolveBody, ctx: Ctx = Depends(get_ctx)):
    items = await compute_discrepancies(ctx.scope)
    if not any(d.id == did for d in items):
        raise HTTPException(404, "Discrepancy not found")
    await db.discrepancy_reviews.update_one(
        {"discrepancy_id": did, **ctx.scope},
        {"$set": {"status": body.status, "note": body.note, "updated_at": now_utc()}}, upsert=True)
    return next(d for d in await compute_discrepancies(ctx.scope) if d.id == did)


@router.get("/analytics", response_model=Analytics)
async def analytics(ctx: Ctx = Depends(get_ctx), fy: str = "all"):
    recs = await load_records(ctx.scope)
    disc = await compute_discrepancies(ctx.scope, recs)
    return build_analytics(recs, fy, duplicate_extras(disc))


@router.get("/dashboard", response_model=Dashboard)
async def dashboard(ctx: Ctx = Depends(get_ctx)):
    from routers.documents import _doc_out

    recs = await load_records(ctx.scope)
    docs = await db.documents.find(ctx.scope, {"_id": 0}).sort("uploaded_at", -1).to_list(500)
    disc = await compute_discrepancies(ctx.scope, recs)
    prof = await db.profiles.find_one({"user_id": ctx.user_id}, {"_id": 0}) or {}
    if ctx.ws == "sample":
        prof = {"full_name": "Sample Worker (Fictional)", "city": "Pune", "work_type": "Delivery & ride-hailing"}
    items = completeness(recs, len(docs), disc, prof)
    a = build_analytics(recs, "all", duplicate_extras(disc))
    recent = sorted(recs, key=lambda r: r["created_at"], reverse=True)[:5]
    return Dashboard(
        total_earnings=a.total_earnings, confirmed_earnings=a.confirmed_earnings,
        pending_confirmations=sum(1 for r in recs if r["status"] == "ai_extracted"),
        open_discrepancies=sum(1 for d in disc if d.status == "open"),
        platforms=len(a.by_platform), documents=len(docs),
        completeness_score=round(sum(i.score for i in items), 1), completeness=items,
        recent_documents=[await _doc_out(d) for d in docs[:4]],
        recent_records=[WorkRecord(**clean(r)) for r in recent],
        discrepancy_alerts=[d for d in disc if d.status == "open"][:4],
    )


@router.get("/passport.pdf")
async def passport_pdf(ctx: Ctx = Depends(get_ctx), fy: str = Query("all")):
    all_recs = await load_records(ctx.scope)
    recs = [r for r in all_recs if in_fy(r, fy)]
    disc = [d for d in await compute_discrepancies(ctx.scope, all_recs)
            if any(rid in {r["id"] for r in recs} for rid in d.record_ids) or not d.record_ids]
    prof = await db.profiles.find_one({"user_id": ctx.user_id}, {"_id": 0}) or {}
    if ctx.ws == "sample":
        prof = {"full_name": "Sample Worker (Fictional)", "city": "Pune", "state": "Maharashtra",
                "work_type": "Delivery & ride-hailing"}
    pid = "KK-" + uuid.uuid4().hex[:10].upper()
    a = build_analytics(all_recs, fy, duplicate_extras(disc))
    pdf = build_passport(prof, recs, a, disc, ctx.ws == "sample", pid)
    name = f"KaamKavach_Passport{'_SAMPLE' if ctx.ws == 'sample' else ''}_{fy}.pdf"
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"})


__all__ = ["router", "earnings_of", "DocumentOut"]
