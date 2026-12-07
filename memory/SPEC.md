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
- Earnings = gross + incentives − deductions. Discrepancies computed live (lib/recon.py): earnings_difference (|earnings − net_payout| ≥ ₹1; id includes the amount so a changed difference re-opens), possible_duplicate (same platform+period+payout), possible_missing_record (month gaps per platform). Neutral language.
- Possible-duplicate groups: only the first copy counts in analytics/dashboard/passport/assistant totals unless the worker marks it "Not an issue" (dismissed). Legacy earnings-difference reviews (old id without amount) still apply. Privacy "Delete all" also removes issued passports (QR then returns 404).
- If Gemini finds no payout in a document, net_payout = calculated earnings with 0 confidence + a note (no false ₹0 differences).
- Analytics UI: metric tabs (earnings / net payout / active days), click a platform (legend, bar, pie or list) to focus it; MonthStat has payout_by_platform + days_by_platform.
- Mobile: ledger shows cards below md; record detail has "Open source file".
- Officially Verified is never set by the app.
- Extraction: POST /api/documents (multipart) → background Gemini (gemini-3-flash-preview via EMERGENT_LLM_KEY) → records AI Extracted → worker reviews in ReviewSheet → POST /documents/{id}/confirm.
- Upload/retry blocked (403) if profile consent_ai_processing is false. Docs left 'processing' by a restart are marked failed (retryable) at startup. Sample seeding guarded by unique `sample_seeds.user_id`.
- Passport: GET /api/passport.pdf?ws&fy (reportlab, disclaimer).
- Assistant: POST /api/assistant/chat (SSE), context = worker's records with [R#]/[D#] refs.
- Privacy: /api/privacy/summary, /privacy/export (JSON), DELETE /privacy/all, DELETE /documents/{id}; POST /sample/reset.
- EN/HI UI toggle (lib/i18n.tsx).

## Routes (frontend)
/, /sign-in, /sign-up, /app (dashboard), /app/documents, /app/ledger, /app/reconciliation, /app/analytics, /app/passport, /app/assistant, /app/profile, /app/privacy

## Round 3 additions
- Theme: charcoal (#1C1917 / stone), emerald (#047857 primary, #059669 confirm), warm ivory (#FAF7F0 bg), amber (#D97706/#F59E0B accents, pending/AI Extracted). Officially Verified badge = charcoal/amber.
- Passport PDF: `GET /api/passport.pdf?ws&fy&lang=en|hi|mr&base=<origin>`. All languages use FreeSans + reportlab shaping (uharfbuzz, ParagraphStyle shaping=1). Each PDF gets an unguessable ID `KK-<16 hex>`, a QR code → `<origin>/verify/<id>`, and a `passports` doc {id, user_id, workspace, sha256, created_at, summary}.
- Public (no login) `GET /api/verify/{id}` → minimal summary (worker first name + initial, totals, counts, is_sample); `POST /api/verify/{id}/file` → {match} by SHA-256. Frontend page `/verify/:pid` uses publicGet/publicUpload (no token wait).
- Reconciliation: open "possible missing record" cards (real workspace) have "Upload missing document" → POST /api/documents.
- Assistant context uses duplicate-excluded totals (same as dashboard).
- TokenBridge clears the query cache only on a real account switch/sign-out (not on Clerk's initial load).

## Languages (English / Hindi / Marathi)
- Frontend: `lib/i18n.tsx` (`Lang = "en"|"hi"|"mr"`, `t(key)` dictionary keys; Marathi dict `lib/i18n-mr.ts` typed `Record<TKey,string>`), plus `tr(english)` for UI phrases and backend-generated English text (notifications, discrepancy titles/calculations/explanations, methodology) via `lib/phrases.ts` (PHRASES exact map + PATTERNS regex for numeric strings). Unknown text falls back to English. Switching is display-only; stored data is never rewritten. Shared `components/LanguageMenu.tsx` (testids `language-switch`, `landing-language-switch`, `*-option-en|hi|mr`). Profile preferred_language accepts mr.
- Assistant: ChatRequest.language en|hi|mr; system prompt answers in chosen language, keeps sources, treats document text as data (ignores embedded instructions).
- PDF: `lib/pdf_i18n.py` translates methodology, engagement note, discrepancy text for hi/mr; filenames suffixed `_HI`/`_MR`.

## AI financial intelligence (added)
- Reconciliation types now also: `overlapping_period` (same platform, different ranges sharing days; amount 0, calc shows overlap days and max double-count), `unusual_deduction` (≥3 records on platform; deduction share = deductions ÷ (gross+incentives) ≥ median of other records + 10pp AND ≥ 1.5× median; amount = excess over usual).
- `GET /api/insights?ws&fy` (lib/insights.py, all programmed): months (earnings, payout, deductions, deduction_rate, change_pct vs previous month with records, top platform, reviewed share, sources), platforms (share %, per active day, deduction rate), forecast = next month ESTIMATE: mean of last ≤3 months with earnings, range min–max, confidence high (3 months, spread ≤20%) / medium (3 months or spread ≤35%) / low; needs ≥2 months. Duplicates excluded like analytics.
- `POST /api/insights/summary {fy, language}`: Gemini explains ONLY the computed facts (lib/ai.summarize_insights), cites sources, forecast called estimate; cached in `insight_summaries` by sha256(lang|facts); 403 if real-workspace AI consent off; 404 no records; 503 AI down. Deleted by Privacy "delete all".
- Smart notification after extraction when new records create open findings (link /app/reconciliation).
- Assistant context includes monthly figures + labelled forecast. Passport PDF adds monthly/platform bar charts, monthly insights table and labelled estimate (en/hi/mr); FY-scoped PDF only lists missing months of that FY.
- Frontend: components/Insights.tsx — FinancialInsights (Analytics page; AI explanation on button click, re-mounted per lang/ws/fy) and InsightStrip (Dashboard). Query key ["insights", ws, fy], invalidated by invalidateWorkData.
