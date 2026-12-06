"""Work Evidence Passport PDF (reportlab)."""

import io
from datetime import datetime, timezone

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.charts.barcharts import HorizontalBarChart, VerticalBarChart
from reportlab.graphics.shapes import Drawing, String
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from lib.pdf_i18n import NOTE, methodology, tx
from lib.recon import earnings_of, inr
from models.schemas import Analytics, Discrepancy, Insights

# FreeSans covers Latin, Devanagari and ₹; shapable=True (with uharfbuzz) renders conjuncts and matras correctly.
_FONTS = {"FS": "/usr/share/fonts/truetype/freefont/FreeSans.ttf",
          "FSB": "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf"}


class PassportFontError(RuntimeError):
    """A PDF font is missing on this server — only Passport export fails, the rest of the API keeps running."""


def _ensure_fonts() -> None:
    # Registered on first PDF build (not at import) so a missing font can never stop the API from booting.
    for name, path in _FONTS.items():
        if name in pdfmetrics.getRegisteredFontNames():
            continue
        try:
            pdfmetrics.registerFont(TTFont(name, path, shapable=True))
        except Exception as exc:
            raise PassportFontError(f"PDF font {path} unavailable: {exc}") from exc

NAVY = colors.HexColor("#1C1917")   # charcoal
BLUE = colors.HexColor("#047857")   # emerald
TEAL = colors.HexColor("#B45309")   # amber
MUTED = colors.HexColor("#57534E")
LINE = colors.HexColor("#E7E0D2")
IVORY = colors.HexColor("#FAF7F0")


def _styles(lang: str) -> dict:
    # FreeSans covers Latin + Devanagari, so Devanagari names/platforms also render in the English PDF.
    reg, bold, sh = "FS", "FSB", 1
    return {
        "title": ParagraphStyle("t", fontName=bold, fontSize=20, textColor=NAVY, leading=26, shaping=sh),
        "sub": ParagraphStyle("s", fontName=reg, fontSize=9.5, textColor=MUTED, leading=13, shaping=sh),
        "h": ParagraphStyle("h", fontName=bold, fontSize=12, textColor=BLUE, spaceBefore=10, spaceAfter=4, leading=16, shaping=sh),
        "b": ParagraphStyle("b", fontName=reg, fontSize=8.5, textColor=NAVY, leading=12, shaping=sh),
        "hh": ParagraphStyle("hh", fontName=bold, fontSize=8.5, textColor=colors.white, leading=12, shaping=sh),
        "warn": ParagraphStyle("w", fontName=reg, fontSize=8.5, textColor=colors.HexColor("#92400E"), leading=12,
                               backColor=colors.HexColor("#FEF3C7"), borderPadding=6, shaping=sh),
    }


S = _styles("en")

L = {
    "en": {
        "sample": "SAMPLE WORKSPACE — FICTIONAL DEMONSTRATION DATA. NOT A REAL WORKER RECORD.",
        "title": "KaamKavach AI · Work Evidence Passport", "tag": "Your Work. Your Records. Your Rights.",
        "pid": "Passport ID", "gen": "Generated", "fy": "Financial year", "ally": "All years",
        "worker": "Worker", "wcols": ["Name", "City / State", "Work type", "Platforms"],
        "summary": "Earnings summary", "scols": ["Total earnings", "Worker-confirmed", "Pending confirmation", "Reported net payouts", "Records"],
        "plat": "Platform-wise earnings & engagement", "pcols": ["Platform", "Earnings", "Confirmed", "Net payout", "Active days", "Tasks"],
        "eng": "Engagement credits: {d} recorded active days ({c} confirmed) across {p} platform(s).",
        "dup": "Note: {n} possible duplicate record(s) are listed below but counted only once in the totals until reviewed by the worker.",
        "recs": "Engagement records with source references", "rcols": ["Platform", "Period", "Earnings", "Payout", "Days", "Status", "Source"],
        "none": "No records", "manual": "Manual entry", "edited": " (edited)",
        "disc": "Possible discrepancies", "dcols": ["Type", "Platform / period", "Calculation", "Status"],
        "nodisc": "No possible discrepancies detected in the selected records.", "method": "Methodology", "charts": "Earnings charts", "cmonth": "Monthly earnings (₹)", "cplat": "Earnings by platform (₹)",
        "ins": "Financial insights (calculated from your records)", "icols": ["Month", "Earnings", "Change", "Deduction share", "Top platform"],
        "fc": "Next-month ESTIMATE for {m}: about {e} (range {lo} – {hi}), confidence: {c}.",
        "fcnote": "This is an estimate from past records only — not a prediction, promise or guarantee of income.",
        "conf": {"low": "low", "medium": "medium", "high": "high"},
        "status": {"ai_extracted": "AI Extracted", "worker_confirmed": "Worker Confirmed", "officially_verified": "Officially Verified"},
        "dstatus": {"open": "Open", "resolved": "Resolved", "dismissed": "Dismissed"},
        "qr": "Scan to check authenticity", "verify": "Verify at",
        "disclaimer": ("DISCLAIMER: This Work Evidence Passport is a personal record compiled from documents provided by the worker and "
                       "information extracted with AI assistance and reviewed by the worker. It is NOT an official government certificate, "
                       "not issued or endorsed by any platform or authority, and does not guarantee eligibility for any government benefit, "
                       "loan or scheme. Status labels: 'AI Extracted' = not yet reviewed; 'Worker Confirmed' = reviewed by the worker; "
                       "'Officially Verified' = only when backed by authorised evidence. The QR check only confirms that this file "
                       "was generated by KaamKavach AI and has not been altered — not that the underlying figures are officially verified."),
    },
    "hi": {
        "sample": "नमूना वर्कस्पेस — काल्पनिक प्रदर्शन डेटा। यह किसी वास्तविक श्रमिक का रिकॉर्ड नहीं है।",
        "title": "कामकवच एआई · कार्य साक्ष्य पासपोर्ट", "tag": "आपका काम। आपके रिकॉर्ड। आपके अधिकार।",
        "pid": "पासपोर्ट आईडी", "gen": "बनाया गया", "fy": "वित्तीय वर्ष", "ally": "सभी वर्ष",
        "worker": "श्रमिक", "wcols": ["नाम", "शहर / राज्य", "काम का प्रकार", "प्लेटफ़ॉर्म"],
        "summary": "कमाई का सारांश", "scols": ["कुल कमाई", "श्रमिक द्वारा पुष्टि", "पुष्टि बाकी", "दर्ज शुद्ध भुगतान", "रिकॉर्ड"],
        "plat": "प्लेटफ़ॉर्म-वार कमाई और जुड़ाव", "pcols": ["प्लेटफ़ॉर्म", "कमाई", "पुष्टि", "शुद्ध भुगतान", "सक्रिय दिन", "कार्य"],
        "eng": "जुड़ाव क्रेडिट: {p} प्लेटफ़ॉर्म पर {d} दर्ज सक्रिय दिन ({c} पुष्टि)।",
        "dup": "नोट: {n} संभावित डुप्लिकेट रिकॉर्ड नीचे दिखाए गए हैं, पर श्रमिक की समीक्षा तक कुल में केवल एक बार गिने गए हैं।",
        "recs": "स्रोत संदर्भ सहित जुड़ाव रिकॉर्ड", "rcols": ["प्लेटफ़ॉर्म", "अवधि", "कमाई", "भुगतान", "दिन", "स्थिति", "स्रोत"],
        "none": "कोई रिकॉर्ड नहीं", "manual": "मैन्युअल प्रविष्टि", "edited": " (संपादित)",
        "disc": "संभावित अंतर", "dcols": ["प्रकार", "प्लेटफ़ॉर्म / अवधि", "गणना", "स्थिति"],
        "nodisc": "चुने गए रिकॉर्ड में कोई संभावित अंतर नहीं मिला।", "method": "गणना पद्धति", "charts": "कमाई चार्ट", "cmonth": "मासिक कमाई (₹)", "cplat": "प्लेटफ़ॉर्म अनुसार कमाई (₹)",
        "ins": "वित्तीय अंतर्दृष्टि (आपके रिकॉर्ड से गणना)", "icols": ["महीना", "कमाई", "बदलाव", "कटौती हिस्सा", "मुख्य प्लेटफ़ॉर्म"],
        "fc": "{m} के लिए अगले महीने का अनुमान: लगभग {e} (सीमा {lo} – {hi}), विश्वसनीयता: {c}।",
        "fcnote": "यह केवल पिछले रिकॉर्ड पर आधारित अनुमान है — आय की भविष्यवाणी, वादा या गारंटी नहीं।",
        "conf": {"low": "कम", "medium": "मध्यम", "high": "अधिक"},
        "status": {"ai_extracted": "एआई द्वारा निकाला गया", "worker_confirmed": "श्रमिक द्वारा पुष्टि", "officially_verified": "आधिकारिक रूप से सत्यापित"},
        "dstatus": {"open": "खुला", "resolved": "हल हुआ", "dismissed": "कोई समस्या नहीं"},
        "qr": "प्रामाणिकता जाँचने के लिए स्कैन करें", "verify": "यहाँ सत्यापित करें",
        "disclaimer": ("अस्वीकरण: यह कार्य साक्ष्य पासपोर्ट श्रमिक द्वारा दिए गए दस्तावेज़ों और एआई की सहायता से निकाली गई, श्रमिक द्वारा "
                       "जाँची गई जानकारी से बना एक व्यक्तिगत रिकॉर्ड है। यह कोई आधिकारिक सरकारी प्रमाणपत्र नहीं है, किसी प्लेटफ़ॉर्म या "
                       "प्राधिकरण द्वारा जारी या समर्थित नहीं है, और किसी भी सरकारी लाभ, ऋण या योजना की पात्रता की गारंटी नहीं देता। "
                       "'आधिकारिक रूप से सत्यापित' स्थिति केवल अधिकृत साक्ष्य होने पर ही दी जाती है। क्यूआर जाँच केवल यह पुष्टि करती है कि "
                       "यह फ़ाइल कामकवच एआई द्वारा बनाई गई है और बदली नहीं गई है — यह नहीं कि आँकड़े आधिकारिक रूप से सत्यापित हैं।"),
    },
    "mr": {
        "sample": "नमुना कार्यक्षेत्र — काल्पनिक प्रात्यक्षिक डेटा. ही कोणत्याही खऱ्या कामगाराची नोंद नाही.",
        "title": "कामकवच एआय · कार्य पुरावा पासपोर्ट", "tag": "तुमचे काम. तुमच्या नोंदी. तुमचे हक्क.",
        "pid": "पासपोर्ट आयडी", "gen": "तयार केले", "fy": "आर्थिक वर्ष", "ally": "सर्व वर्षे",
        "worker": "कामगार", "wcols": ["नाव", "शहर / राज्य", "कामाचा प्रकार", "प्लॅटफॉर्म"],
        "summary": "कमाईचा सारांश", "scols": ["एकूण कमाई", "कामगाराने पुष्टी केलेली", "पुष्टी बाकी", "नमूद निव्वळ देयके", "नोंदी"],
        "plat": "प्लॅटफॉर्मनिहाय कमाई आणि सहभाग", "pcols": ["प्लॅटफॉर्म", "कमाई", "पुष्टी", "निव्वळ देयक", "सक्रिय दिवस", "कामे"],
        "eng": "सहभाग क्रेडिट: {p} प्लॅटफॉर्मवर {d} नोंदवलेले सक्रिय दिवस ({c} पुष्टी).",
        "dup": "टीप: {n} संभाव्य दुहेरी नोंदी खाली दाखवल्या आहेत, पण कामगाराच्या तपासणीपर्यंत एकूणमध्ये फक्त एकदाच मोजल्या आहेत.",
        "recs": "स्रोत संदर्भांसह सहभाग नोंदी", "rcols": ["प्लॅटफॉर्म", "कालावधी", "कमाई", "देयक", "दिवस", "स्थिती", "स्रोत"],
        "none": "कोणतीही नोंद नाही", "manual": "हाताने नोंद", "edited": " (संपादित)",
        "disc": "संभाव्य तफावती", "dcols": ["प्रकार", "प्लॅटफॉर्म / कालावधी", "गणना", "स्थिती"],
        "nodisc": "निवडलेल्या नोंदींमध्ये कोणतीही संभाव्य तफावत आढळली नाही.", "method": "गणना पद्धत", "charts": "कमाई तक्ते", "cmonth": "मासिक कमाई (₹)", "cplat": "प्लॅटफॉर्मनिहाय कमाई (₹)",
        "ins": "आर्थिक निरीक्षणे (तुमच्या नोंदींवरून गणना)", "icols": ["महिना", "कमाई", "बदल", "वजावट हिस्सा", "मुख्य प्लॅटफॉर्म"],
        "fc": "{m} साठी पुढील महिन्याचा अंदाज: सुमारे {e} (श्रेणी {lo} – {hi}), विश्वासार्हता: {c}.",
        "fcnote": "हा फक्त मागील नोंदींवर आधारित अंदाज आहे — उत्पन्नाचे भाकीत, वचन किंवा हमी नाही.",
        "conf": {"low": "कमी", "medium": "मध्यम", "high": "जास्त"},
        "status": {"ai_extracted": "एआयने काढलेले", "worker_confirmed": "कामगाराने पुष्टी केलेले", "officially_verified": "अधिकृतपणे सत्यापित"},
        "dstatus": {"open": "खुली", "resolved": "सुटली", "dismissed": "समस्या नाही"},
        "qr": "सत्यता तपासण्यासाठी स्कॅन करा", "verify": "येथे पडताळा",
        "disclaimer": ("अस्वीकरण: हा कार्य पुरावा पासपोर्ट कामगाराने दिलेल्या दस्तऐवजांमधून आणि एआयच्या मदतीने काढलेल्या, कामगाराने "
                       "तपासलेल्या माहितीतून तयार केलेली वैयक्तिक नोंद आहे. हे अधिकृत सरकारी प्रमाणपत्र नाही, कोणत्याही प्लॅटफॉर्म किंवा "
                       "प्राधिकरणाने जारी किंवा समर्थित केलेले नाही, आणि कोणत्याही सरकारी लाभ, कर्ज किंवा योजनेच्या पात्रतेची हमी देत नाही. "
                       "'अधिकृतपणे सत्यापित' स्थिती फक्त अधिकृत पुरावा असल्यासच दिली जाते. QR तपासणी फक्त ही फाइल कामकवच एआयने तयार केली "
                       "आहे आणि बदललेली नाही याची खात्री करते — आकडे अधिकृतपणे सत्यापित आहेत असे नाही."),
    },
}
STATUS = L["en"]["status"]


def _qr(url: str, size: float = 26 * mm) -> Drawing:
    w = QrCodeWidget(url)
    x1, y1, x2, y2 = w.getBounds()
    d = Drawing(size, size, transform=[size / (x2 - x1), 0, 0, size / (y2 - y1), 0, 0])
    d.add(w)
    return d


def _table(rows, widths, header_bg=NAVY):
    t = Table([[Paragraph(str(c), S["hh"] if ri == 0 else S["b"]) for c in r] for ri, r in enumerate(rows)],
              colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), header_bg),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, IVORY]),
    ]))
    return t


def _bar(values: list[float], labels: list[str], title: str, horizontal: bool, w: float, h: float) -> Drawing:
    d = Drawing(w, h)
    d.add(String(0, h - 10, title, fontName="FSB", fontSize=8.5, fillColor=NAVY))
    c = HorizontalBarChart() if horizontal else VerticalBarChart()
    c.x, c.y = (84, 14) if horizontal else (34, 26)
    c.width, c.height = w - c.x - 10, h - c.y - 22
    c.data = [values or [0]]
    c.bars[0].fillColor = BLUE
    c.bars[0].strokeColor = None
    c.valueAxis.valueMin = 0
    c.valueAxis.labels.fontName = "FS"
    c.valueAxis.labels.fontSize = 6.5
    c.valueAxis.labelTextFormat = lambda v: f"{v / 1000:.0f}k" if v >= 1000 else f"{v:.0f}"
    c.categoryAxis.categoryNames = labels or ["—"]
    c.categoryAxis.labels.fontName = "FS"
    c.categoryAxis.labels.fontSize = 6.5
    if not horizontal and len(labels) > 6:
        c.categoryAxis.labels.angle = 35
        c.categoryAxis.labels.dy = -6
    d.add(c)
    return d


def build_passport(profile: dict, records: list[dict], analytics: Analytics, discrepancies: list[Discrepancy],
                   is_sample: bool, passport_id: str, lang: str = "en", verify_url: str | None = None,
                   insights: Insights | None = None) -> bytes:
    _ensure_fonts()
    global S
    lang = lang if lang in ("hi", "mr") else "en"
    S, T = _styles(lang), L[lang]
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm,
                            bottomMargin=14 * mm, title="KaamKavach Work Evidence Passport")
    gen = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")
    el = []
    if is_sample:
        el += [Paragraph(T["sample"], S["warn"]), Spacer(1, 8)]
    head = [Paragraph(T["title"], S["title"]),
            Paragraph(f"{T['tag']} &nbsp;|&nbsp; {T['pid']}: {passport_id} &nbsp;|&nbsp; {T['gen']}: {gen} "
                      f"&nbsp;|&nbsp; {T['fy']}: {analytics.fy if analytics.fy != 'all' else T['ally']}", S["sub"])]
    if verify_url:
        qr_cell = [_qr(verify_url), Paragraph(T["qr"], S["sub"])]
        ht = Table([[head, qr_cell]], colWidths=[146 * mm, 32 * mm])
        ht.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
        el.append(ht)
    else:
        el += head
    eng = analytics.engagement
    el += [
        Spacer(1, 8),
        Paragraph(T["worker"], S["h"]),
        _table([T["wcols"],
                [profile.get("full_name") or "—", ", ".join(x for x in [profile.get("city"), profile.get("state")] if x) or "—",
                 profile.get("work_type") or "—", str(len(analytics.by_platform))]], [45 * mm, 45 * mm, 45 * mm, 43 * mm], TEAL),
        Paragraph(T["summary"], S["h"]),
        _table([T["scols"],
                [inr(analytics.total_earnings), inr(analytics.confirmed_earnings), inr(analytics.pending_earnings),
                 inr(analytics.total_net_payout), str(analytics.record_count)]], [36 * mm] * 4 + [34 * mm]),
        Paragraph(T["plat"], S["h"]),
        _table([T["pcols"]] +
               [[p.platform, inr(p.earnings), inr(p.confirmed_earnings), inr(p.net_payout), str(p.active_days), str(p.tasks_completed)]
                for p in analytics.by_platform], [44 * mm, 28 * mm, 28 * mm, 28 * mm, 25 * mm, 25 * mm]),
        Spacer(1, 4),
        Paragraph(T["eng"].format(d=eng.total_active_days, c=eng.confirmed_active_days, p=eng.platforms_engaged)
                  + f" {NOTE.get(lang, eng.note)}", S["b"]),
    ]
    if analytics.excluded_duplicates:
        el.append(Paragraph(T["dup"].format(n=analytics.excluded_duplicates), S["b"]))
    if analytics.by_month:
        plats = analytics.by_platform[:6]
        charts = Table([[_bar([m.earnings for m in analytics.by_month], [m.month for m in analytics.by_month], T["cmonth"], False, 92 * mm, 52 * mm),
                         _bar([p.earnings for p in reversed(plats)], [p.platform[:22] for p in reversed(plats)], T["cplat"], True, 86 * mm, 52 * mm)]],
                       colWidths=[92 * mm, 86 * mm])
        charts.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        el += [Paragraph(T["charts"], S["h"]), charts]
    if insights and insights.months:
        el += [Paragraph(T["ins"], S["h"]),
               _table([T["icols"]] + [[x.month, inr(x.earnings),
                                       (f"{x.change_pct:+.1f}%" if x.change_pct is not None else "—"),
                                       (f"{x.deduction_rate * 100:.1f}%" if x.deduction_rate is not None else "—"), x.top_platform]
                                      for x in insights.months], [28 * mm, 32 * mm, 28 * mm, 34 * mm, 56 * mm])]
        if insights.forecast:
            f = insights.forecast
            el += [Spacer(1, 4), Paragraph(T["fc"].format(m=f.month, e=inr(f.estimate), lo=inr(f.low), hi=inr(f.high),
                                                          c=T["conf"][f.confidence]) + " " + T["fcnote"], S["warn"])]
    rows = [[r["platform"], f"{r['period_start']} → {r['period_end']}", inr(earnings_of(r)), inr(r["net_payout"]),
             str(r.get("active_days", 0)), T["status"][r["status"]] + (T["edited"] if r.get("worker_edited") else ""),
             f"{r.get('source_filename') or T['manual']}{(' p.' + str(r['source_page'])) if r.get('source_page') else ''}"]
            for r in records] or [[T["none"], "", "", "", "", "", ""]]
    el += [
        Paragraph(T["recs"], S["h"]),
        _table([T["rcols"]] + rows, [26 * mm, 33 * mm, 20 * mm, 20 * mm, 14 * mm, 28 * mm, 37 * mm]),
        Paragraph(T["disc"], S["h"]),
    ]
    if discrepancies:
        el.append(_table([T["dcols"]] +
                         [[tx(d.title, lang), f"{d.platform}<br/>{d.period}", tx(d.calculation, lang),
                           T["dstatus"].get(d.status, d.status) + (f": {d.resolution_note}" if d.resolution_note else "")]
                          for d in discrepancies],
                         [38 * mm, 36 * mm, 76 * mm, 28 * mm]))
    else:
        el.append(Paragraph(T["nodisc"], S["b"]))
    el += [Paragraph(T["method"], S["h"])] + [Paragraph(f"• {m}", S["b"]) for m in methodology(analytics.methodology, lang)]
    if verify_url:
        el.append(Paragraph(f"{T['verify']}: {verify_url}", S["sub"]))
    el += [Spacer(1, 10), Paragraph(T["disclaimer"], S["warn"])]
    doc.build(el)
    return buf.getvalue()
