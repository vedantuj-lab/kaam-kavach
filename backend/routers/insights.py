import hashlib
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.ai import summarize_insights
from lib.ctx import Ctx, get_ctx
from lib.db import db
from lib.insights import build_insights, facts_for_ai
from lib.recon import compute_discrepancies, duplicate_extras, load_records
from models.schemas import InsightSummary, InsightSummaryRequest, Insights

router = APIRouter(tags=["insights"])


async def _compute(ctx: Ctx, fy: str):
    recs = await load_records(ctx.scope)
    disc = await compute_discrepancies(ctx.scope, recs)
    return build_insights(recs, fy, duplicate_extras(disc), disc), disc


@router.get("/insights", response_model=Insights)
async def insights(ctx: Ctx = Depends(get_ctx), fy: str = Query("all")):
    return (await _compute(ctx, fy))[0]


@router.post("/insights/summary", response_model=InsightSummary)
async def insight_summary(body: InsightSummaryRequest, ctx: Ctx = Depends(get_ctx)):
    prof = await db.profiles.find_one({"user_id": ctx.user_id}, {"consent_ai_processing": 1})
    if ctx.ws == "real" and prof and prof.get("consent_ai_processing") is False:
        raise HTTPException(403, "AI processing consent is turned off in your Profile.")
    ins, disc = await _compute(ctx, body.fy)
    if not ins.months:
        raise HTTPException(404, "No records in this period yet. Upload and confirm statements to get insights.")
    facts = facts_for_ai(ins, disc, ctx.ws == "sample")
    key = hashlib.sha256(f"{body.language}|{facts}".encode()).hexdigest()
    hit = await db.insight_summaries.find_one({**ctx.scope, "key": key}, {"_id": 0})
    if hit:
        return InsightSummary(text=hit["text"], generated_at=hit["generated_at"], cached=True)
    try:
        text = await summarize_insights(facts, body.language)
    except Exception:
        raise HTTPException(503, "AI insights are unavailable right now. The calculated figures below are still accurate.")
    doc = {**ctx.scope, "key": key, "fy": body.fy, "language": body.language, "text": text, "generated_at": datetime.now(timezone.utc).isoformat()}
    await db.insight_summaries.update_one({**ctx.scope, "key": key}, {"$set": doc}, upsert=True)
    return InsightSummary(text=text, generated_at=doc["generated_at"])
