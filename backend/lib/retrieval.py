"""Lightweight retrieval for the assistant: rank a worker's records by relevance
to their question, keeping the prompt bounded regardless of ledger size."""

import re

_STOP = {"the", "a", "an", "of", "in", "on", "for", "to", "is", "are", "my", "me", "i", "what",
         "how", "much", "many", "did", "do", "does", "total", "all", "show", "tell", "about",
         "and", "or", "vs", "with", "this", "that", "it", "earn", "earned", "earning"}


def rank_records(recs: list[dict], question: str, limit: int = 30) -> list[dict]:
    terms = {t for t in re.findall(r"[a-z0-9]+", question.lower()) if len(t) > 2 and t not in _STOP}
    if not terms:
        return sorted(recs, key=lambda r: r.get("created_at") or "", reverse=True)[:limit]
    scored = []
    for r in recs:
        blob = " ".join(str(r.get(k) or "") for k in
                        ("platform", "source_filename", "period_start", "period_end", "status", "notes")).lower()
        score = sum(1 for t in terms if t in blob)
        if score:
            scored.append((score, r.get("created_at") or "", r))
    scored.sort(key=lambda x: (x[0], x[1]), reverse=True)  # relevance, then newest
    picked = [r for _, _, r in scored[:limit]]
    if len(picked) < limit:
        seen = {r["id"] for r in picked}
        picked += [r for r in sorted(recs, key=lambda r: r.get("created_at") or "", reverse=True)
                   if r["id"] not in seen][: limit - len(picked)]
    return picked
