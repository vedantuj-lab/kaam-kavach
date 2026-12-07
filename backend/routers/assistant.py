"""Gemini assistant grounded in the worker's own records (streamed over SSE)."""

import asyncio
import json
import logging

from emergentintegrations.llm.chat import StreamDone, TextDelta, UserMessage
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from lib.ai import assistant_chat, assistant_system
from lib.ctx import Ctx, clean, get_ctx
from lib.db import db
from lib.insights import build_insights
from lib.recon import build_analytics, compute_discrepancies, duplicate_extras, earnings_of, load_records
from lib.retrieval import rank_records
from models.schemas import ChatBody, ChatMessage

router = APIRouter(tags=["assistant"])
logger = logging.getLogger(__name__)
_saves: set[asyncio.Task] = set()  # keep references so pending reply saves are never garbage-collected


async def _context(ctx: Ctx, question: str = "") -> str:
    recs = await load_records(ctx.scope)
    docs = await db.documents.find(ctx.scope, {"_id": 0}).sort("uploaded_at", 1).to_list(200)
    disc = await compute_discrepancies(ctx.scope, recs)
    a = build_analytics(recs, "all", duplicate_extras(disc))
    shown = rank_records(recs, question)
    hidden = len(recs) - len(shown)
    lines = [f"Workspace: {'SAMPLE (fictional demo data — say so when answering)' if ctx.ws == 'sample' else 'Worker real records'}"]
    lines.append("DOCUMENTS:")
    for i, d in enumerate(docs, 1):
        lines.append(f"[D{i}] {d['filename']} status={d['status']} platform={d.get('platform_detected')}")
    lines.append(f"RECORDS (earnings = gross + incentives - deductions) — {len(shown)} of {len(recs)} most relevant"
                 + (f"; {hidden} less-relevant record(s) summarised in TOTALS only" if hidden > 0 else "") + ":")
    for i, r in enumerate(shown, 1):
        lines.append(
            f"[R{i} · {r.get('source_filename') or 'manual'}{' p.' + str(r['source_page']) if r.get('source_page') else ''}] "
            f"{r['platform']} {r['period_start']}..{r['period_end']} gross={r['gross_earnings']} incentives={r['incentives']} "
            f"deductions={r['deductions']} earnings={earnings_of(r)} net_payout={r['net_payout']} days={r.get('active_days', 0)} "
            f"tasks={r.get('tasks_completed', 0)} status={r['status']}")
    lines.append(f"TOTALS: total_earnings={a.total_earnings} confirmed={a.confirmed_earnings} pending={a.pending_earnings} "
                 f"net_payout={a.total_net_payout} active_days={a.engagement.total_active_days} by_fy_available={a.available_fys}"
                 + (f" (totals count {a.excluded_duplicates} possible-duplicate record(s) only once until the worker reviews them)"
                    if a.excluded_duplicates else ""))
    lines.append("PLATFORMS: " + "; ".join(f"{p.platform}={p.earnings} ({p.records} records)" for p in a.by_platform))
    lines.append("POSSIBLE DISCREPANCIES:")
    for d in disc:
        lines.append(f"- {d.title} | {d.platform} | {d.period} | {d.calculation} | status={d.status} | sources={d.sources}")
    ins = build_insights(recs, "all", duplicate_extras(disc), disc)
    lines.append("MONTHLY (programmed; change vs previous month with records):")
    for x in ins.months:
        lines.append(f"- {x.month}: earnings={x.earnings} payout={x.net_payout} deductions={x.deductions} "
                     f"deduction_rate={round(x.deduction_rate * 100, 1) if x.deduction_rate is not None else 'n/a'}% "
                     f"change={x.change_pct if x.change_pct is not None else 'n/a'}% top={x.top_platform}")
    if ins.forecast:
        f = ins.forecast
        lines.append(f"FORECAST (ESTIMATE ONLY, not a guarantee): {f.month} ≈ {f.estimate} (range {f.low}–{f.high}, "
                     f"confidence {f.confidence}). {f.method}")
    if not recs:
        lines.append("(No records yet — suggest uploading platform statements in Documents.)")
    return "\n".join(lines)



def _saved(task: asyncio.Task) -> None:
    _saves.discard(task)
    if not task.cancelled() and task.exception():
        logger.error("saving assistant reply failed: %s", task.exception())


@router.get("/assistant/history", response_model=list[ChatMessage])
async def history(ctx: Ctx = Depends(get_ctx)):
    msgs = await db.chat_messages.find(ctx.scope, {"_id": 0}).sort("created_at", 1).to_list(200)
    return [ChatMessage(**clean(m)) for m in msgs]


@router.delete("/assistant/history")
async def clear_history(ctx: Ctx = Depends(get_ctx)):
    await db.chat_messages.delete_many(ctx.scope)
    return {"deleted": True}


@router.post("/assistant/chat")
async def chat(body: ChatBody, ctx: Ctx = Depends(get_ctx)):
    prior = await db.chat_messages.find(ctx.scope, {"_id": 0}).sort("created_at", -1).to_list(8)
    convo = "\n".join(f"{m['role'].upper()}: {m['content']}" for m in reversed(prior))
    system = assistant_system(await _context(ctx, body.message), body.language)
    await db.chat_messages.insert_one(ChatMessage(**ctx.scope, role="user", content=body.message).model_dump())
    prompt = (f"Earlier conversation:\n{convo}\n\n" if convo else "") + f"Worker's question: {body.message}"

    async def gen():
        parts: list[str] = []
        try:
            llm = assistant_chat(system)
            async for ev in llm.stream_message(UserMessage(text=prompt)):
                if isinstance(ev, TextDelta):
                    parts.append(ev.content)
                    yield f"data: {json.dumps({'delta': ev.content})}\n\n"
                elif isinstance(ev, StreamDone):
                    break
            yield "data: [DONE]\n\n"
        except Exception:
            logger.exception("assistant failed")
            msg = "Sorry, the assistant is unavailable right now. Please try again shortly."
            parts = [msg]
            yield f"data: {json.dumps({'error': msg})}\n\n"
        finally:
            # Runs even if the client disconnects mid-stream; persist what was produced.
            text = "".join(parts) or "(No answer — the request was interrupted.)"
            task = asyncio.ensure_future(db.chat_messages.insert_one(
                ChatMessage(**ctx.scope, role="assistant", content=text).model_dump()))
            _saves.add(task)
            task.add_done_callback(_saved)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
