# KaamKavach AI

A worker-owned work-record platform for India's gig workers. Upload platform
statements, payout screenshots or CSV exports; AI extracts the figures; the
worker reviews and confirms every value; everything lands in a source-linked
**Universal Work Ledger**, gets checked by a neutral **Reconciliation
Engine**, and can be exported as a trilingual **Work Evidence Passport** PDF.

KaamKavach is a *personal record* tool — it is not an official government
certificate, does not verify records on its own, and never claims or guarantees
eligibility for any benefit or scheme.

## Features

- **Smart Document Intelligence** — PDF/JPG/PNG/CSV upload to MongoDB GridFS;
  Gemini extraction (multimodal — scanned photos included) with per-field
  confidence scores, source page/row/excerpt references, detected document
  type, and a review sheet where workers correct values before confirming.
  Consent-gated; uploads disabled in the Sample Workspace.
- **Universal Work Ledger** — every record keeps its source document, page,
  CSV row and excerpt; gross earnings, incentives, deductions, calculated
  earnings and stated net payout are kept distinct; manual entry supported.
- **Reconciliation Engine** — flags *possible* earnings differences, possible
  duplicates, missing months and unusual deductions, each with the full
  calculation and source references shown. Neutral language only — never
  framed as fraud. Review statuses: Awaiting review / Explained / Corrected /
  Not an issue, with notes.
- **AI Work Insights** — `GET /api/insights`: deterministic, evidence-linked
  findings (pending confirmations, open discrepancies, month-over-month
  trend, platform comparison, deduction share, documentation gaps), each
  citing its records and sources. An optional Gemini pass only re-phrases the
  computed facts in the worker's language — it cannot introduce figures.
- **Smart Notifications** — one deduped warning per open discrepancy,
  synced after record/document mutations; extraction and confirmation
  notifications on upload.
- **Earnings Forecast** — estimate-only projection (average month, next
  month, FY total) clearly labelled as an estimate, never merged into
  actuals.
- **Earnings & Engagement analytics** — platform-wise and monthly views by
  financial year (Apr–Mar), engagement-day credits, transparent methodology.
- **Work Evidence Passport** — downloadable PDF (English / हिंदी / मराठी)
  with earnings summary, engagement records, source references, confirmation
  status, discrepancies, methodology and disclaimer; each passport gets an
  unguessable ID + QR code for public authenticity/file-integrity checks.
- **AI Assistant** — Gemini chat grounded only in the signed-in worker's own
  records and documents. Keyword retrieval (`lib/retrieval.py`) selects the
  most relevant records plus aggregate totals, keeping the prompt bounded;
  replies cite source references inline, stream over SSE, and the model is
  instructed to say when information is unavailable.
- **Privacy & Data Control Centre** — per-workspace data summary, JSON export,
  document-level and full-workspace deletion.
- **Multilingual UI** — English, Hindi and Marathi across navigation, forms,
  errors, notifications, assistant and generated PDFs.
- **Sample Workspace** — clearly-labelled fictional demo data (₹26,000 across
  3 platforms) kept strictly separate from real records.

## Stack

- **Backend** — FastAPI, Motor (async MongoDB), Pydantic v2, Clerk JWT auth,
  `emergentintegrations` LLM client (Gemini), reportlab PDF generation.
- **Frontend** — Vite + React 19 + TypeScript strict, Tailwind v4, shadcn/ui,
  TanStack Query, Clerk React.

## Layout

```
backend/    FastAPI app — server.py, routers/, lib/, models/, tests/
frontend/   Vite + React app — src/pages, src/components, src/lib
scripts/    clerk_token.py dev helper (mint test session JWTs)
tests/      Playwright e2e workspace (pre-scaffolded)
memory/     SPEC.md
```

## Running

Backend (Python venv with `backend/requirements.txt` installed):

```bash
cd backend && uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

Frontend:

```bash
cd frontend && npm install && npm run dev   # http://localhost:3000
```

The Vite dev server proxies `/api/*` to `http://localhost:8001`, so frontend
code always uses relative `/api` paths.

## Configuration

`backend/.env` (never commit it):

| Variable | Purpose |
|---|---|
| `MONGO_URL` | MongoDB connection string |
| `DB_NAME` | Database name |
| `CORS_ORIGINS` | Comma-separated allowed origins (default `*`) |
| `CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | Clerk auth; required for all `/api` routes except `/api/clerk/config`, the Clerk proxy and `/api/verify/*` |
| `EMERGENT_LLM_KEY` | LLM key for document extraction and the assistant |
| `APP_URL` | Public origin used in Passport QR verify links |
| `APP_TZ` | Timezone for server-side "today" (default UTC) |

## API surface (all under `/api`, auth via `Authorization: Bearer` or `__session` cookie)

- `documents` — upload, list, detail, file download, retry, confirm, delete
- `records` — list/create/read/update/confirm/delete ledger records
- `discrepancies` — computed list + resolve/correct/dismiss/re-open
- `analytics`, `insights`, `dashboard`, `passport.pdf`
- `assistant` — history, clear, streamed chat
- `profile`, `notifications`, `sample/reset`, `privacy/*`
- `verify/{pid}` (+ `/file` hash check) — public, no login

Every query is scoped by `{user_id, workspace}`; `ws=real|sample` selects the
workspace (sample seeds itself on first access).

## Testing

Backend unit/integration tests (pytest, hits the live uvicorn process —
`backend/pytest.ini` is canonical, do not change `addopts`):

```bash
cd backend && pytest                 # parallel: -n 2 --dist loadscope
cd backend && pytest -n 0            # serial when needed
```

`backend/tests/test_ledger_logic.py` covers ledger math and the
reconciliation engine without needing MongoDB.

Frontend:

```bash
cd frontend && npm run typecheck     # tsc -b --noEmit (strict)
cd frontend && npm run lint          # oxlint
cd frontend && npm run build
```

Playwright e2e specs live in `tests/e2e/` (scaffolded, not yet populated).

## Notes for contributors

- `frontend/src/lib/types.ts` mirrors `backend/models/schemas.py` by hand —
  keep them in sync in the same edit.
- i18n: keyed strings live in `src/lib/i18n.tsx` (+ `i18n-mr.ts`); dynamic
  English strings with numbers are handled by `src/lib/phrases.ts` patterns.
  Backend-generated text has matching patterns in `backend/lib/pdf_i18n.py`.
- Passport PDFs need FreeSans TTFs (Devanagari-capable) at
  `/usr/share/fonts/truetype/freefont/`; a missing font returns 503 for that
  endpoint only.
- Never mark records `officially_verified` without authorised evidence; the
  UI reserves that status and the app never sets it itself.
