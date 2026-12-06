import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
from lib.db import client, db, ensure_indexes  # noqa: E402

try:  # launched as `backend.server` (the default)
    from backend.clerk_auth import clerk_router
except ModuleNotFoundError:  # launched from inside backend/ as `server`
    from clerk_auth import clerk_router

from routers import account, assistant, documents, insights, ledger, verify  # noqa: E402


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.index_task = asyncio.create_task(ensure_indexes())
    # Extraction tasks live in memory; any document left 'processing' by a restart can be retried.
    await db.documents.update_many({"status": "processing"}, {"$set": {
        "status": "failed", "error": "Extraction was interrupted. Please retry."}})
    yield
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()


app = FastAPI(lifespan=lifespan, title="KaamKavach AI")
api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"message": "KaamKavach AI API", "status": "ok"}


api_router.include_router(documents.router)
api_router.include_router(ledger.router)
api_router.include_router(assistant.router)
api_router.include_router(account.router)
api_router.include_router(verify.router)
api_router.include_router(insights.router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app.include_router(clerk_router)  # /api/clerk/config and /api/__clerk/*
# Include the router in the main app — keep last
app.include_router(api_router)
