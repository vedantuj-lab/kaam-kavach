# KaamKavach AI — Living Spec

Tagline: Your Work. Your Records. Your Rights. AI-powered personal work-record platform for Indian gig workers.

## Auth
- Emergent-managed Clerk, **Google sign-in only** (`/sign-in`, `/sign-up` use Clerk components). Signed-in users land on `/app`.
- Frontend sends `Authorization: Bearer <Clerk token>` via `setTokenGetter` (components/auth/TokenBridge.tsx). Backend `require_user` (backend/clerk_auth.py).
- No roles/admin. Every query scoped by `user_id` + `workspace`.

## Workspaces
- `ws=real` (default) = worker's genuine records. `ws=sample` = fictional labelled demo, auto-seeded per user on first access (backend/lib/sample.py), `is_sample=True`. Uploads disabled in sample.
- Sample facts: Platform A (Sample) ₹12,000 (Apr–Jun 2025, 3 records), Platform B (Sample) ₹8,500 (Apr–May), Platform C (Sample) ₹5,500 (May–Jun). Total ₹26,000. One ₹800 earnings difference (Platform B May 2025: gross 3600 + inc 800 − ded 400 = 4000 vs payout 3200). 3 records AI Extracted, 4 Worker Confirmed. FY 2025-26.

## Data model (Mongo)
- documents: id, user_id, workspace, filename, mime_type, size_bytes, status(processing|extracted|confirmed|failed), pages, platform_detected, overall_confidence, extraction_notes, error, file_id (GridFS bucket `doc_files`), is_sample, uploaded_at
- records: WorkRecord (models/schemas.py) — platform, period_start/end, gross_earnings, incentives, deductions, net_payout, active_days, tasks_completed, confidence per field, status(ai_extracted|worker_confirmed|officially_verified), source_filename/page/excerpt, worker_edited
- discrepancy_reviews (status open|resolved|dismissed + note keyed by deterministic discrepancy id), notifications, chat_messages, profiles

## Key logic
- Earnings = gross + incentives − deductions. Discrepancies computed live (lib/recon.py): earnings_difference (|earnings − net_payout| ≥ ₹1), possible_duplicate (same platform+period+payout), possible_missing_record (month gaps per platform). Neutral language.
- Officially Verified is never set by the app.
- Extraction: POST /api/documents (multipart) → background Gemini (gemini-3-flash-preview via EMERGENT_LLM_KEY) → records AI Extracted → worker reviews in ReviewSheet → POST /documents/{id}/confirm.
- Upload/retry blocked (403) if profile consent_ai_processing is false. Docs left 'processing' by a restart are marked failed (retryable) at startup. Sample seeding guarded by unique `sample_seeds.user_id`.
- Passport: GET /api/passport.pdf?ws&fy (reportlab, disclaimer).
- Assistant: POST /api/assistant/chat (SSE), context = worker's records with [R#]/[D#] refs.
- Privacy: /api/privacy/summary, /privacy/export (JSON), DELETE /privacy/all, DELETE /documents/{id}; POST /sample/reset.
- EN/HI UI toggle (lib/i18n.tsx).

## Routes (frontend)
/, /sign-in, /sign-up, /app (dashboard), /app/documents, /app/ledger, /app/reconciliation, /app/analytics, /app/passport, /app/assistant, /app/profile, /app/privacy
