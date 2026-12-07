// Hand-written mirrors of backend/models/schemas.py — keep in sync.
export type Workspace = "real" | "sample";
export type RecordStatus = "ai_extracted" | "worker_confirmed" | "officially_verified";
export type DocStatus = "processing" | "extracted" | "confirmed" | "failed";

export interface FieldConfidence {
  platform: number;
  period: number;
  gross_earnings: number;
  incentives: number;
  deductions: number;
  net_payout: number;
}

export interface WorkRecord {
  id: string;
  user_id: string;
  workspace: Workspace;
  document_id: string | null;
  source_filename: string | null;
  source_page: number | null;
  source_row: number | null;
  source_excerpt: string | null;
  platform: string;
  period_start: string;
  period_end: string;
  gross_earnings: number;
  incentives: number;
  deductions: number;
  net_payout: number;
  active_days: number;
  tasks_completed: number;
  confidence: FieldConfidence;
  status: RecordStatus;
  worker_edited: boolean;
  is_sample: boolean;
  notes: string | null;
  created_at: string;
  confirmed_at: string | null;
}

export interface RecordUpdate {
  platform?: string;
  period_start?: string;
  period_end?: string;
  gross_earnings?: number;
  incentives?: number;
  deductions?: number;
  net_payout?: number;
  active_days?: number;
  tasks_completed?: number;
  notes?: string;
}

export interface RecordUpdateWithId extends RecordUpdate {
  id: string;
}

export interface DocumentOut {
  id: string;
  workspace: Workspace;
  filename: string;
  mime_type: string;
  size_bytes: number;
  status: DocStatus;
  pages: number | null;
  platform_detected: string | null;
  document_type: string | null;
  overall_confidence: number | null;
  extraction_notes: string | null;
  error: string | null;
  record_count: number;
  has_file: boolean;
  is_sample: boolean;
  uploaded_at: string;
}

export interface DocumentDetail extends DocumentOut {
  records: WorkRecord[];
}

export interface Discrepancy {
  id: string;
  type: "earnings_difference" | "possible_duplicate" | "possible_missing_record" | "overlapping_period" | "unusual_deduction";
  title: string;
  platform: string;
  period: string;
  amount: number;
  calculation: string;
  explanation: string;
  record_ids: string[];
  sources: string[];
  status: "open" | "resolved" | "dismissed";
  resolution_note: string | null;
}

export interface PlatformStat {
  platform: string;
  earnings: number;
  confirmed_earnings: number;
  net_payout: number;
  records: number;
  active_days: number;
  tasks_completed: number;
}

export interface MonthStat {
  month: string;
  earnings: number;
  by_platform: Record<string, number>;
  payout_by_platform: Record<string, number>;
  days_by_platform: Record<string, number>;
}

export interface EngagementSummary {
  total_active_days: number;
  confirmed_active_days: number;
  total_tasks: number;
  platforms_engaged: number;
  max_days_single_platform: number;
  reference_single_platform_days: number;
  reference_multi_platform_days: number;
  note: string;
}

export interface Analytics {
  fy: string;
  available_fys: string[];
  total_earnings: number;
  confirmed_earnings: number;
  pending_earnings: number;
  total_net_payout: number;
  record_count: number;
  excluded_duplicates: number;
  by_platform: PlatformStat[];
  by_month: MonthStat[];
  engagement: EngagementSummary;
  methodology: string[];
}

export interface CompletenessItem {
  label: string;
  score: number;
  max: number;
  hint: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  workspace: Workspace;
  kind: "info" | "success" | "warning";
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  created_at: string;
}

export interface Dashboard {
  total_earnings: number;
  confirmed_earnings: number;
  pending_confirmations: number;
  open_discrepancies: number;
  platforms: number;
  documents: number;
  completeness_score: number;
  completeness: CompletenessItem[];
  recent_documents: DocumentOut[];
  recent_records: WorkRecord[];
  discrepancy_alerts: Discrepancy[];
}

export interface Profile {
  full_name: string;
  city: string;
  state: string;
  work_type: string;
  phone: string;
  preferred_language: "en" | "hi" | "mr";
  consent_ai_processing: boolean;
}

export interface ChatMessage {
  id: string;
  user_id: string;
  workspace: Workspace;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export type PrivacySummary = Record<"documents" | "records" | "notifications" | "chat_messages" | "discrepancy_reviews", number>;

export interface PassportSummary {
  worker: string;
  is_sample: boolean;
  fy: string;
  language: string;
  total_earnings: number;
  confirmed_earnings: number;
  record_count: number;
  platform_count: number;
  open_discrepancies: number;
}

export interface PassportCheck {
  id: string;
  created_at: string;
  summary: PassportSummary;
}

export interface FileCheck {
  match: boolean;
}

// ---- Financial insights (mirrors backend/models/schemas.py) ----
export interface MonthInsight {
  month: string;
  earnings: number;
  net_payout: number;
  deductions: number;
  deduction_rate: number | null;
  change_pct: number | null;
  prev_month: string | null;
  top_platform: string;
  active_days: number;
  records: number;
  confirmed_share: number;
  sources: string[];
}

export interface PlatformInsight {
  platform: string;
  earnings: number;
  share_pct: number;
  per_active_day: number | null;
  deduction_rate: number | null;
  records: number;
}

export interface Forecast {
  month: string;
  estimate: number;
  low: number;
  high: number;
  basis_months: string[];
  confidence: "low" | "medium" | "high";
  method: string;
}

export interface Insights {
  fy: string;
  months: MonthInsight[];
  platforms: PlatformInsight[];
  forecast: Forecast | null;
  unusual_deductions: number;
  open_findings: number;
  excluded_duplicates: number;
}

export interface InsightSummaryRequest {
  fy: string;
  language: "en" | "hi" | "mr";
}

export interface InsightSummary {
  text: string;
  generated_at: string;
  cached: boolean;
}
