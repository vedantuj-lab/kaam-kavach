"""Pydantic models — mirrored by hand in frontend/src/lib/types.ts. Keep in sync."""

import re
import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

Workspace = Literal["real", "sample"]
RecordStatus = Literal["ai_extracted", "worker_confirmed", "officially_verified"]
DocStatus = Literal["processing", "extracted", "confirmed", "failed"]


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class FieldConfidence(BaseModel):
    platform: float = 0
    period: float = 0
    gross_earnings: float = 0
    incentives: float = 0
    deductions: float = 0
    net_payout: float = 0


class WorkRecord(BaseModel):
    id: str = Field(default_factory=new_id)
    user_id: str
    workspace: Workspace
    document_id: Optional[str] = None
    source_filename: Optional[str] = None
    source_page: Optional[int] = None
    source_row: Optional[int] = None
    source_excerpt: Optional[str] = None
    platform: str
    period_start: str  # YYYY-MM-DD
    period_end: str
    gross_earnings: float = 0
    incentives: float = 0
    deductions: float = 0
    net_payout: float = 0
    active_days: int = 0
    tasks_completed: int = 0
    confidence: FieldConfidence = Field(default_factory=FieldConfidence)
    status: RecordStatus = "ai_extracted"
    worker_edited: bool = False
    is_sample: bool = False
    notes: Optional[str] = None
    created_at: datetime = Field(default_factory=now_utc)
    confirmed_at: Optional[datetime] = None


class RecordUpdate(BaseModel):
    platform: Optional[str] = None
    period_start: Optional[str] = None
    period_end: Optional[str] = None
    gross_earnings: Optional[float] = None
    incentives: Optional[float] = None
    deductions: Optional[float] = None
    net_payout: Optional[float] = None
    active_days: Optional[int] = None
    tasks_completed: Optional[int] = None
    notes: Optional[str] = None

    @field_validator("period_start", "period_end")
    @classmethod
    def _iso_date(cls, v: Optional[str]) -> Optional[str]:
        # A malformed date would crash FY grouping downstream; reject it at the edge.
        if v is None:
            return v
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
            raise ValueError("Date must be in YYYY-MM-DD format")
        try:
            datetime.strptime(v, "%Y-%m-%d")
        except ValueError:
            raise ValueError("Date must be a valid calendar date")
        return v


class RecordUpdateWithId(RecordUpdate):
    id: str


class ConfirmDocumentBody(BaseModel):
    records: list[RecordUpdateWithId] = []


class DocumentOut(BaseModel):
    id: str
    workspace: Workspace
    filename: str
    mime_type: str
    size_bytes: int
    status: DocStatus
    pages: Optional[int] = None
    platform_detected: Optional[str] = None
    document_type: Optional[str] = None
    overall_confidence: Optional[float] = None
    extraction_notes: Optional[str] = None
    error: Optional[str] = None
    record_count: int = 0
    has_file: bool = True
    is_sample: bool = False
    uploaded_at: datetime


class DocumentDetail(DocumentOut):
    records: list[WorkRecord] = []


class Discrepancy(BaseModel):
    id: str
    type: Literal["earnings_difference", "possible_duplicate", "possible_missing_record",
                  "overlapping_period", "unusual_deduction"]
    title: str
    platform: str
    period: str
    amount: float = 0
    calculation: str
    explanation: str
    record_ids: list[str] = []
    sources: list[str] = []
    status: Literal["open", "resolved", "dismissed"] = "open"
    resolution_note: Optional[str] = None


class ResolveBody(BaseModel):
    status: Literal["open", "resolved", "dismissed"]
    note: Optional[str] = None


class PlatformStat(BaseModel):
    platform: str
    earnings: float
    confirmed_earnings: float
    net_payout: float
    records: int
    active_days: int
    tasks_completed: int


class MonthStat(BaseModel):
    month: str  # YYYY-MM
    earnings: float
    by_platform: dict[str, float]
    payout_by_platform: dict[str, float] = {}
    days_by_platform: dict[str, int] = {}


class EngagementSummary(BaseModel):
    total_active_days: int
    confirmed_active_days: int
    total_tasks: int
    platforms_engaged: int
    max_days_single_platform: int
    reference_single_platform_days: int = 90
    reference_multi_platform_days: int = 120
    note: str


class Analytics(BaseModel):
    fy: str
    available_fys: list[str]
    total_earnings: float
    confirmed_earnings: float
    pending_earnings: float
    total_net_payout: float
    record_count: int
    excluded_duplicates: int = 0
    by_platform: list[PlatformStat]
    by_month: list[MonthStat]
    engagement: EngagementSummary
    methodology: list[str]


class CompletenessItem(BaseModel):
    label: str
    score: float
    max: float
    hint: str


class Notification(BaseModel):
    id: str = Field(default_factory=new_id)
    user_id: str
    workspace: Workspace
    kind: Literal["info", "success", "warning"] = "info"
    title: str
    body: str
    link: Optional[str] = None
    ref: Optional[str] = None  # dedupe key for auto-generated notifications (e.g. discrepancy id)
    read: bool = False
    created_at: datetime = Field(default_factory=now_utc)


class Dashboard(BaseModel):
    total_earnings: float
    confirmed_earnings: float
    pending_confirmations: int
    open_discrepancies: int
    platforms: int
    documents: int
    completeness_score: float
    completeness: list[CompletenessItem]
    recent_documents: list[DocumentOut]
    recent_records: list[WorkRecord]
    discrepancy_alerts: list[Discrepancy]


class Profile(BaseModel):
    full_name: str = ""
    city: str = ""
    state: str = ""
    work_type: str = ""
    phone: str = ""
    preferred_language: Literal["en", "hi", "mr"] = "en"
    consent_ai_processing: bool = True


class ChatMessage(BaseModel):
    id: str = Field(default_factory=new_id)
    user_id: str
    workspace: Workspace
    role: Literal["user", "assistant"]
    content: str
    created_at: datetime = Field(default_factory=now_utc)


class ChatBody(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    language: Literal["en", "hi", "mr"] = "en"


# ---- Financial insights: every figure is programmed; AI only explains them ----
class MonthInsight(BaseModel):
    month: str                      # YYYY-MM (record assigned by period_start month)
    earnings: float
    net_payout: float
    deductions: float
    deduction_rate: Optional[float] = None   # deductions ÷ (gross + incentives), 0..1
    change_pct: Optional[float] = None       # vs previous month with records
    prev_month: Optional[str] = None
    top_platform: str = ""
    active_days: int = 0
    records: int = 0
    confirmed_share: float = 0               # share of earnings from worker-confirmed records, 0..1
    sources: list[str] = []


class PlatformInsight(BaseModel):
    platform: str
    earnings: float
    share_pct: float
    per_active_day: Optional[float] = None
    deduction_rate: Optional[float] = None
    records: int


class Forecast(BaseModel):
    month: str
    estimate: float
    low: float
    high: float
    basis_months: list[str]
    confidence: Literal["low", "medium", "high"]
    method: str


class Insights(BaseModel):
    fy: str
    months: list[MonthInsight]
    platforms: list[PlatformInsight]
    forecast: Optional[Forecast] = None
    unusual_deductions: int = 0
    open_findings: int = 0
    excluded_duplicates: int = 0


class InsightSummaryRequest(BaseModel):
    fy: str = "all"
    language: Literal["en", "hi", "mr"] = "en"


class InsightSummary(BaseModel):
    text: str
    generated_at: str
    cached: bool = False
