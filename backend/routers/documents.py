"""Document upload, AI extraction, review & confirmation. Files live in Mongo GridFS,
only reachable through the owner's authenticated requests."""

import asyncio
import logging
import math
import re
from datetime import datetime

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from motor.motor_asyncio import AsyncIOMotorGridFSBucket

from lib.ai import extract_document
from lib.ctx import Ctx, clean, get_ctx
from lib.db import db
from models.schemas import (ConfirmDocumentBody, DocumentDetail, DocumentOut, FieldConfidence,
                            Notification, WorkRecord, now_utc)

router = APIRouter(tags=["documents"])
logger = logging.getLogger(__name__)
_fs: AsyncIOMotorGridFSBucket | None = None


def get_fs() -> AsyncIOMotorGridFSBucket:
    """Created on first use inside the running event loop (building it at import binds Motor to the wrong loop)."""
    global _fs
    if _fs is None:
        _fs = AsyncIOMotorGridFSBucket(db, bucket_name="doc_files")
    return _fs

ALLOWED = {
    "application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png", "text/csv": ".csv",
}
MAX_BYTES = 10 * 1024 * 1024
_tasks: set[asyncio.Task] = set()


def _mime(file: UploadFile) -> str:
    name = (file.filename or "").lower()
    ct = (file.content_type or "").lower()
    if name.endswith(".csv") or ct in ("text/csv", "application/vnd.ms-excel"):
        return "text/csv"
    if name.endswith((".jpg", ".jpeg")) or ct == "image/jpeg":
        return "image/jpeg"
    if name.endswith(".png") or ct == "image/png":
        return "image/png"
    if name.endswith(".pdf") or ct == "application/pdf":
        return "application/pdf"
    return ct


async def _doc_out(d: dict) -> DocumentOut:
    n = await db.records.count_documents({"document_id": d["id"], "user_id": d["user_id"]})
    d = clean(dict(d))
    return DocumentOut(**d, record_count=n, has_file=bool(d.get("file_id")))


def _num(v) -> float:
    try:
        n = float(str(v).replace(",", "").replace("₹", "").strip() or 0)
    except ValueError:
        return 0.0
    return round(n, 2) if math.isfinite(n) else 0.0


def _date10(v) -> str | None:
    """Strict YYYY-MM-DD (first 10 chars), or None — keeps malformed model output out of the ledger."""
    s = str(v or "")[:10]
    try:
        datetime.strptime(s, "%Y-%m-%d")
        return s
    except ValueError:
        return None


def _maybe_int(v):
    n = _num(v)
    return int(n) if n else None


def _safe_filename(name: str) -> str:
    """Header-safe filename: no quotes, backslashes or control chars that could break Content-Disposition."""
    return re.sub(r'["\\\r\n\x00-\x1f]', "_", name)[:150] or "document"


async def _run_extraction(doc: dict, data: bytes) -> None:
    scope = {"user_id": doc["user_id"], "workspace": doc["workspace"]}
    try:
        result = await asyncio.wait_for(extract_document(data, doc["mime_type"], doc["filename"]), timeout=150)
        # The worker may have deleted the document while Gemini was reading it.
        if not await db.documents.find_one({"id": doc["id"], **scope}, {"_id": 1}):
            return
        recs = []
        for r in result.get("records") or []:
            period_start = _date10(r.get("period_start"))
            if not period_start:
                continue
            period_end = _date10(r.get("period_end")) or period_start
            conf = dict(r.get("confidence") or {})
            notes = None
            gross, inc, ded = _num(r.get("gross_earnings")), _num(r.get("incentives")), abs(_num(r.get("deductions")))
            if r.get("net_payout") in (None, "", "null"):
                # Payout not shown in the document: mirror the calculated earnings, flag it for review.
                r["net_payout"] = round(gross + inc - ded, 2)
                conf["net_payout"] = 0
                notes = "Net payout was not shown in the document; set equal to calculated earnings. Please check."
            recs.append(WorkRecord(
                **scope, document_id=doc["id"], source_filename=doc["filename"],
                source_page=int(_num(r.get("source_page")) or 1), source_row=_maybe_int(r.get("source_row")),
                source_excerpt=str(r.get("source_excerpt") or "")[:200],
                platform=str(r.get("platform") or result.get("platform") or "Unknown").strip()[:120],
                period_start=period_start, period_end=period_end,
                gross_earnings=gross, incentives=inc,
                deductions=ded, net_payout=_num(r.get("net_payout")), notes=notes,
                active_days=int(_num(r.get("active_days"))), tasks_completed=int(_num(r.get("tasks_completed"))),
                confidence=FieldConfidence(**{k: _num(conf.get(k)) for k in FieldConfidence.model_fields}),
            ).model_dump())
        if recs:
            await db.records.insert_many(recs)
        await db.documents.update_one({"id": doc["id"], **scope}, {"$set": {
            "status": "extracted", "pages": _maybe_int(result.get("pages")),
            "document_type": str(result.get("document_type"))[:120] if result.get("document_type") else None,
            "platform_detected": str(result.get("platform"))[:120] if result.get("platform") else None,
            "overall_confidence": _num(result.get("overall_confidence")),
            "extraction_notes": str(result.get("notes"))[:500] if result.get("notes") else None,
        }})
        await db.notifications.insert_one(Notification(
            **scope, kind="success" if recs else "warning",
            title=f"Extraction complete: {doc['filename']}",
            body=f"{len(recs)} record(s) found and waiting for your confirmation." if recs
            else "No earnings records were found. Check the document or add records manually.",
            link="/app/documents",
        ).model_dump())
        if recs:
            new_ids = {r["id"] for r in recs}
            found = [d for d in await compute_discrepancies(scope) if d.status == "open" and set(d.record_ids) & new_ids]
            if found:
                await db.notifications.insert_one(Notification(
                    **scope, kind="warning", title=f"Reconciliation: {len(found)} item(s) to review",
                    body=f"New records from {doc['filename']} have possible differences to check. Each comes with its calculation.",
                    link="/app/reconciliation",
                ).model_dump())
    except Exception as exc:  # surface any failure to the worker; never leave it 'processing'
        logger.exception("extraction failed for %s", doc["id"])
        await db.documents.update_one({"id": doc["id"], **scope}, {"$set": {
            "status": "failed", "error": "AI extraction could not read this document. You can retry or delete it."}})
        await db.notifications.insert_one(Notification(
            **scope, kind="warning", title=f"Extraction failed: {doc['filename']}",
            body=str(exc)[:160] or "Please retry.", link="/app/documents").model_dump())


def _start(doc: dict, data: bytes) -> None:
    t = asyncio.create_task(_run_extraction(doc, data))
    _tasks.add(t)
    t.add_done_callback(_tasks.discard)


@router.post("/documents", response_model=DocumentOut)
async def upload_document(file: UploadFile = File(...), ctx: Ctx = Depends(get_ctx)):
    if ctx.ws == "sample":
        raise HTTPException(400, "Uploads are disabled in the sample workspace. Switch to My Records.")
    prof = await db.profiles.find_one({"user_id": ctx.user_id}, {"consent_ai_processing": 1})
    if prof and prof.get("consent_ai_processing") is False:
        raise HTTPException(403, "AI processing consent is turned off in your Profile. Turn it on to upload documents for extraction.")
    mime = _mime(file)
    if mime not in ALLOWED:
        raise HTTPException(415, "Only PDF, JPG, PNG and CSV files are supported.")
    data = await file.read()
    if not data:
        raise HTTPException(400, "The file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File is larger than 10 MB.")
    file_id = await get_fs().upload_from_stream(file.filename or "document", data, metadata={"user_id": ctx.user_id})
    doc = {
        "id": str(__import__("uuid").uuid4()), **ctx.scope, "filename": file.filename or "document",
        "mime_type": mime, "size_bytes": len(data), "status": "processing", "pages": None,
        "document_type": None, "platform_detected": None, "overall_confidence": None,
        "extraction_notes": None, "error": None,
        "file_id": str(file_id), "is_sample": False, "uploaded_at": now_utc(),
    }
    await db.documents.insert_one(dict(doc))
    _start(doc, data)
    return await _doc_out(doc)


@router.get("/documents", response_model=list[DocumentOut])
async def list_documents(ctx: Ctx = Depends(get_ctx)):
    docs = await db.documents.find(ctx.scope, {"_id": 0}).sort("uploaded_at", -1).to_list(500)
    return [await _doc_out(d) for d in docs]


async def _get(ctx: Ctx, doc_id: str) -> dict:
    d = await db.documents.find_one({"id": doc_id, **ctx.scope}, {"_id": 0})
    if not d:
        raise HTTPException(404, "Document not found")
    return d


@router.get("/documents/{doc_id}", response_model=DocumentDetail)
async def get_document(doc_id: str, ctx: Ctx = Depends(get_ctx)):
    d = await _get(ctx, doc_id)
    recs = await db.records.find({"document_id": doc_id, **ctx.scope}, {"_id": 0}).sort("period_start", 1).to_list(1000)
    base = await _doc_out(d)
    return DocumentDetail(**base.model_dump(), records=[WorkRecord(**clean(r)) for r in recs])


@router.get("/documents/{doc_id}/file")
async def get_document_file(doc_id: str, ctx: Ctx = Depends(get_ctx)):
    d = await _get(ctx, doc_id)
    if not d.get("file_id"):
        raise HTTPException(404, "No stored file for this document")
    stream = await get_fs().open_download_stream(ObjectId(d["file_id"]))
    data = await stream.read()
    return Response(data, media_type=d["mime_type"],
                    headers={"Content-Disposition": f'inline; filename="{_safe_filename(d["filename"])}"',
                             "Cache-Control": "no-store"})


@router.post("/documents/{doc_id}/retry", response_model=DocumentOut)
async def retry_extraction(doc_id: str, ctx: Ctx = Depends(get_ctx)):
    d = await _get(ctx, doc_id)
    if not d.get("file_id"):
        raise HTTPException(400, "No stored file to re-process")
    if d["status"] == "processing":
        raise HTTPException(409, "Extraction already running")
    prof = await db.profiles.find_one({"user_id": ctx.user_id}, {"consent_ai_processing": 1})
    if prof and prof.get("consent_ai_processing") is False:
        raise HTTPException(403, "AI processing consent is turned off in your Profile.")
    await db.records.delete_many({"document_id": doc_id, **ctx.scope, "status": "ai_extracted"})
    stream = await get_fs().open_download_stream(ObjectId(d["file_id"]))
    data = await stream.read()
    await db.documents.update_one({"id": doc_id, **ctx.scope}, {"$set": {"status": "processing", "error": None}})
    d["status"] = "processing"
    _start(d, data)
    return await _doc_out(d)


@router.post("/documents/{doc_id}/confirm", response_model=DocumentDetail)
async def confirm_document(doc_id: str, body: ConfirmDocumentBody, ctx: Ctx = Depends(get_ctx)):
    """Apply the worker's corrections, then mark every record of the document Worker Confirmed."""
    await _get(ctx, doc_id)
    for upd in body.records:
        changes = upd.model_dump(exclude_none=True, exclude={"id"})
        if changes:
            await db.records.update_one({"id": upd.id, "document_id": doc_id, **ctx.scope},
                                        {"$set": {**changes, "worker_edited": True}})
    await db.records.update_many({"document_id": doc_id, **ctx.scope, "status": "ai_extracted"},
                                 {"$set": {"status": "worker_confirmed", "confirmed_at": now_utc()}})
    await db.documents.update_one({"id": doc_id, **ctx.scope}, {"$set": {"status": "confirmed"}})
    await sync_discrepancy_notifications(ctx.scope)
    return await get_document(doc_id, ctx)


@router.delete("/documents/{doc_id}")
async def delete_document(doc_id: str, ctx: Ctx = Depends(get_ctx)):
    """Explicit worker action: removes the stored file and the records extracted from it."""
    d = await _get(ctx, doc_id)
    if d.get("file_id"):
        try:
            await get_fs().delete(ObjectId(d["file_id"]))
        except Exception:
            logger.warning("file already gone for %s", doc_id)
    removed = await db.records.delete_many({"document_id": doc_id, **ctx.scope})
    await db.documents.delete_one({"id": doc_id, **ctx.scope})
    await sync_discrepancy_notifications(ctx.scope)
    return {"deleted": True, "records_removed": removed.deleted_count}
