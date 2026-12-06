# RCA — kaam-kavach deploy (deploy_k8s / CrashLoopBackOff)

## Summary
The initial deploy failed at the `deploy_k8s` step with the backend in CrashLoopBackOff. There were **two independent backend-boot crashes**. The first was infrastructure/manifest (fixed by the deployer). The second is an app-code bug that must be fixed in source by E1.

---

## Issue 1 — Missing font package (FIXED by deployer via manifest)
**Crash (run 13b37db5):**
```
reportlab.pdfbase.ttfonts.TTFError: Can't open file "/usr/share/fonts/truetype/freefont/FreeSans.ttf"
FileNotFoundError: [Errno 2] No such file or directory: '/usr/share/fonts/truetype/freefont/FreeSans.ttf'
  File "/app/backend/lib/passport.py", line 23, in <module>
    pdfmetrics.registerFont(TTFont("FS", "/usr/share/fonts/truetype/freefont/FreeSans.ttf", shapable=True))
```
`backend/lib/passport.py` registers FreeSans/FreeSansBold at import, but the runtime base image did not ship the `freefont` family (DejaVu, registered on the lines just above, was present — that is why the crash lands on the FreeSans line).

**Fix applied:** Added an apt layer installing `fonts-freefont-ttf` to the runtime stage (`final-base`) of `Dockerfile.cloudbuild` (and the final stage of `Dockerfile`). Verified in an eph sandbox that the package provides exactly `/usr/share/fonts/truetype/freefont/FreeSans.ttf` and `FreeSansBold.ttf`. Confirmed resolved — this error no longer appears in the subsequent run (b096d434). The manifest override is staged in GCS and will be adopted by the next redeploy.

---

## Issue 2 — Motor client bound to the wrong event loop (NEEDS E1 CODE FIX)
**Crash (run b096d434):**
```
RuntimeError: Task <Task pending name='Task-2' coro=<LifespanOn.main() ...>> got Future <Future pending ...> attached to a different loop
    await db.documents.update_many({"status": "processing"}, {"$set": {
  File "/app/backend/server.py", line 29, in lifespan
lib.db - ERROR - ensure_indexes(documents.id): Task ... got Future ... attached to a different loop  (lib/db.py:39)
ERROR:    Application startup failed. Exiting.
Backend failed to start at initialization, exiting
```

**Root cause:** In `backend/lib/db.py` the Motor client is instantiated at **module import time**:
```python
# lib/db.py (top level, runs on import)
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]
```
`AsyncIOMotorClient` binds to the event loop active at creation. Because `db.py` is imported at process import (via `from lib.db import client, db, ensure_indexes` in `server.py`), the client attaches to the import-time loop. Uvicorn then starts its own event loop and runs the FastAPI `lifespan`, where the first DB operations execute — `asyncio.create_task(ensure_indexes())` → `db[collection].create_indexes(...)` and `await db.documents.update_many(...)`. Those operations create Futures on uvicorn's loop while the Motor client/pool lives on the import-time loop → `RuntimeError: got Future attached to a different loop`. Startup aborts, the backend exits, the pod CrashLoopBackOffs, and `deploy_k8s` never becomes ready.

This is purely a source-level asyncio/Motor lifecycle bug. It is not a secret issue (`MONGO_URL`/`DB_NAME` are the platform-managed system keys and are present) and not manifest-fixable.

**Suggested fix (E1):** Do not create the Motor client at import time. Create it inside the running loop at startup, e.g.:
- Instantiate `AsyncIOMotorClient` inside the `lifespan` startup (within uvicorn's loop) and expose `client`/`db` via lazy init or `app.state`, OR
- Defer client creation to a `get_db()`/`init_db()` helper called from the lifespan before any query, so the client and all `db.*` operations share the one running loop.

Then re-run the deployment — the font manifest fix is already staged and will carry forward.

**Verification note:** Issue 2 is diagnosed directly from the startup traceback and the source in `lib/db.py` / `server.py`. It was not independently reproduced in the eph sandbox because the sandbox has no `MONGO_URL` secret (import of `lib/db.py` requires it), so a live-loop repro is not possible there — the traceback is explicit and conclusive.
