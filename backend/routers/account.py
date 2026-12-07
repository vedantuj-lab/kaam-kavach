"""Worker profile, notifications, sample workspace reset, and the Privacy & Data Control Centre."""

import json

from bson import ObjectId
from fastapi import HTTPException, APIRouter, Depends
from fastapi.responses import Response

from clerk_auth import require_user
from lib.ctx import Ctx, clean, get_ctx
from lib.db import db
from lib.recon import compute_discrepancies
from lib.sample import reset_sample
from models.schemas import Notification, Profile
from routers.documents import get_fs

router = APIRouter(tags=["account"])


@router.get("/profile", response_model=Profile)
async def get_profile(user: dict = Depends(require_user)):
    p = await db.profiles.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return Profile(**(p or {}))


@router.put("/profile", response_model=Profile)
async def put_profile(body: Profile, user: dict = Depends(require_user)):
    await db.profiles.update_one({"user_id": user["user_id"]},
                                 {"$set": {**body.model_dump(), "user_id": user["user_id"]}}, upsert=True)
    return body


@router.get("/notifications", response_model=list[Notification])
async def notifications(ctx: Ctx = Depends(get_ctx)):
    items = await db.notifications.find(ctx.scope, {"_id": 0}).sort("created_at", -1).to_list(50)
    return [Notification(**clean(n)) for n in items]


@router.post("/notifications/read-all")
async def read_all(ctx: Ctx = Depends(get_ctx)):
    await db.notifications.update_many(ctx.scope, {"$set": {"read": True}})
    return {"ok": True}


@router.post("/notifications/{nid}/read")
async def read_one(nid: str, ctx: Ctx = Depends(get_ctx)):
    res = await db.notifications.update_one({**ctx.scope, "id": nid}, {"$set": {"read": True}})
    if res.matched_count == 0:
        raise HTTPException(404, "Notification not found")
    return {"ok": True}


@router.post("/sample/reset")
async def sample_reset(user: dict = Depends(require_user)):
    await reset_sample(user["user_id"])
    return {"ok": True}


@router.get("/privacy/summary")
async def privacy_summary(ctx: Ctx = Depends(get_ctx)):
    out = {}
    # passports: issued QR summaries stop verifying once the worker erases their data.
    for col in ("documents", "records", "notifications", "chat_messages", "discrepancy_reviews", "passports", "insight_summaries"):
        out[col] = await db[col].count_documents(ctx.scope)
    return out


@router.get("/privacy/export")
async def export_data(ctx: Ctx = Depends(get_ctx)):
    data = {"exported_workspace": ctx.ws,
            "profile": await db.profiles.find_one({"user_id": ctx.user_id}, {"_id": 0, "user_id": 0}) or {}}
    # passports: issued QR summaries stop verifying once the worker erases their data.
    for col in ("documents", "records", "notifications", "chat_messages", "discrepancy_reviews", "passports"):
        data[col] = [clean(d) for d in await db[col].find(ctx.scope, {"_id": 0, "file_id": 0}).to_list(10000)]
    data["discrepancies"] = [d.model_dump() for d in await compute_discrepancies(ctx.scope)]
    body = json.dumps(data, default=str, indent=2, ensure_ascii=False)
    return Response(body, media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="kaamkavach_export_{ctx.ws}.json"'})


@router.delete("/privacy/all")
async def delete_all(ctx: Ctx = Depends(get_ctx)):
    """Explicit worker action from the Privacy Centre: erase everything in this workspace."""
    async for d in db.documents.find({**ctx.scope, "file_id": {"$ne": None}}, {"file_id": 1}):
        try:
            await get_fs().delete(ObjectId(d["file_id"]))
        except Exception:
            pass
    counts = {}
    # passports: issued QR summaries stop verifying once the worker erases their data.
    for col in ("documents", "records", "notifications", "chat_messages", "discrepancy_reviews", "passports"):
        counts[col] = (await db[col].delete_many(ctx.scope)).deleted_count
    if ctx.ws == "sample":
        # Drop the seed marker too, or ensure_sample() would treat the wiped workspace as already seeded.
        await db.sample_seeds.delete_one({"user_id": ctx.user_id})
    return {"deleted": counts}
