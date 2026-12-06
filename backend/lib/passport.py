"""Work Evidence Passport PDF (reportlab)."""

import io
from datetime import datetime, timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from lib.recon import earnings_of, inr
from models.schemas import Analytics, Discrepancy

pdfmetrics.registerFont(TTFont("DV", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DVB", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))

NAVY = colors.HexColor("#0B132B")
BLUE = colors.HexColor("#2563EB")
TEAL = colors.HexColor("#0D9488")
MUTED = colors.HexColor("#475569")
LINE = colors.HexColor("#E2E8F0")

S = {
    "title": ParagraphStyle("t", fontName="DVB", fontSize=20, textColor=NAVY, leading=24),
    "sub": ParagraphStyle("s", fontName="DV", fontSize=9.5, textColor=MUTED, leading=13),
    "h": ParagraphStyle("h", fontName="DVB", fontSize=12, textColor=BLUE, spaceBefore=10, spaceAfter=4),
    "b": ParagraphStyle("b", fontName="DV", fontSize=8.5, textColor=NAVY, leading=11.5),
    "warn": ParagraphStyle("w", fontName="DV", fontSize=8.5, textColor=colors.HexColor("#92400E"), leading=11.5,
                           backColor=colors.HexColor("#FEF3C7"), borderPadding=6),
}
STATUS = {"ai_extracted": "AI Extracted", "worker_confirmed": "Worker Confirmed", "officially_verified": "Officially Verified"}


def _table(rows, widths, header_bg=NAVY):
    t = Table([[Paragraph(str(c), S["b"]) for c in r] for r in rows], colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), header_bg),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
    ]))
    for i in range(len(rows[0])):
        t._cellvalues[0][i].style = ParagraphStyle("hh", parent=S["b"], textColor=colors.white, fontName="DVB")
    return t


def build_passport(profile: dict, records: list[dict], analytics: Analytics, discrepancies: list[Discrepancy],
                   is_sample: bool, passport_id: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm,
                            bottomMargin=14 * mm, title="KaamKavach Work Evidence Passport")
    gen = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")
    el = []
    if is_sample:
        el += [Paragraph("SAMPLE WORKSPACE — FICTIONAL DEMONSTRATION DATA. NOT A REAL WORKER RECORD.", S["warn"]), Spacer(1, 8)]
    el += [
        Paragraph("KaamKavach AI · Work Evidence Passport", S["title"]),
        Paragraph(f"Your Work. Your Records. Your Rights. &nbsp;|&nbsp; Passport ID: {passport_id} &nbsp;|&nbsp; Generated: {gen} "
                  f"&nbsp;|&nbsp; Financial year: {analytics.fy if analytics.fy != 'all' else 'All years'}", S["sub"]),
        Spacer(1, 8),
        Paragraph("Worker", S["h"]),
        _table([["Name", "City / State", "Work type", "Platforms"],
                [profile.get("full_name") or "—", ", ".join(x for x in [profile.get("city"), profile.get("state")] if x) or "—",
                 profile.get("work_type") or "—", str(len(analytics.by_platform))]], [45 * mm, 45 * mm, 45 * mm, 43 * mm], TEAL),
        Paragraph("Earnings summary", S["h"]),
        _table([["Total earnings", "Worker-confirmed", "Pending confirmation", "Reported net payouts", "Records"],
                [inr(analytics.total_earnings), inr(analytics.confirmed_earnings), inr(analytics.pending_earnings),
                 inr(analytics.total_net_payout), str(analytics.record_count)]], [36 * mm] * 4 + [34 * mm]),
        Paragraph("Platform-wise earnings & engagement", S["h"]),
        _table([["Platform", "Earnings", "Confirmed", "Net payout", "Active days", "Tasks"]] +
               [[p.platform, inr(p.earnings), inr(p.confirmed_earnings), inr(p.net_payout), str(p.active_days), str(p.tasks_completed)]
                for p in analytics.by_platform], [44 * mm, 28 * mm, 28 * mm, 28 * mm, 25 * mm, 25 * mm]),
        Spacer(1, 4),
        Paragraph(f"Engagement credits: {analytics.engagement.total_active_days} recorded active days "
                  f"({analytics.engagement.confirmed_active_days} confirmed) across {analytics.engagement.platforms_engaged} platform(s). "
                  f"{analytics.engagement.note}", S["b"]),
    ]
    if analytics.excluded_duplicates:
        el.append(Paragraph(f"Note: {analytics.excluded_duplicates} possible duplicate record(s) are listed below but counted only once "
                            "in the totals until reviewed by the worker.", S["b"]))
    el += [
        Paragraph("Engagement records with source references", S["h"]),
        _table([["Platform", "Period", "Earnings", "Payout", "Days", "Status", "Source"]] +
               [[r["platform"], f"{r['period_start']} → {r['period_end']}", inr(earnings_of(r)), inr(r["net_payout"]),
                 str(r.get("active_days", 0)), STATUS[r["status"]] + (" (edited)" if r.get("worker_edited") else ""),
                 f"{r.get('source_filename') or 'Manual entry'}{(' p.' + str(r['source_page'])) if r.get('source_page') else ''}"]
                for r in records] if records else [["Platform", "Period", "Earnings", "Payout", "Days", "Status", "Source"],
                                                   ["No records", "", "", "", "", "", ""]],
               [26 * mm, 33 * mm, 20 * mm, 20 * mm, 11 * mm, 28 * mm, 40 * mm]),
        Paragraph("Possible discrepancies", S["h"]),
    ]
    if discrepancies:
        el.append(_table([["Type", "Platform / period", "Calculation", "Status"]] +
                         [[d.title, f"{d.platform}<br/>{d.period}", d.calculation,
                           d.status.capitalize() + (f": {d.resolution_note}" if d.resolution_note else "")] for d in discrepancies],
                         [38 * mm, 36 * mm, 76 * mm, 28 * mm]))
    else:
        el.append(Paragraph("No possible discrepancies detected in the selected records.", S["b"]))
    el += [Paragraph("Methodology", S["h"])] + [Paragraph(f"• {m}", S["b"]) for m in analytics.methodology]
    el += [Spacer(1, 10), Paragraph(
        "DISCLAIMER: This Work Evidence Passport is a personal record compiled from documents provided by the worker and "
        "information extracted with AI assistance and reviewed by the worker. It is NOT an official government certificate, "
        "not issued or endorsed by any platform or authority, and does not guarantee eligibility for any government benefit, "
        "loan or scheme. Status labels: 'AI Extracted' = not yet reviewed; 'Worker Confirmed' = reviewed by the worker; "
        "'Officially Verified' = only when backed by authorised evidence.", S["warn"])]
    doc.build(el)
    return buf.getvalue()
