import { createContext, useContext, useState, type ReactNode } from "react";
import { MR } from "@/lib/i18n-mr";
import { PATTERNS, PHRASES } from "@/lib/phrases";

export type Lang = "en" | "hi" | "mr";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी" },
  { code: "mr", label: "मराठी" },
];

// Module-level current language so plain helpers (tr, toasts) can translate. Pages consume the context,
// so they — and every child they render — re-render when it changes; local state/drafts are preserved.
let current: Lang = "en";

/** Translate a literal English UI phrase. Unknown phrases fall back to English. */
export function tr(en: string): string {
  if (current === "en" || !en) return en;
  const hit = PHRASES[en];
  if (hit) return hit[current];
  for (const [re, hi, mr] of PATTERNS) if (re.test(en)) return en.replace(re, current === "hi" ? hi : mr);
  return en;
}

const dict = {
  tagline: { en: "Your Work. Your Records. Your Rights.", hi: "आपका काम। आपका रिकॉर्ड। आपका अधिकार।" },
  dashboard: { en: "Dashboard", hi: "डैशबोर्ड" },
  documents: { en: "Documents", hi: "दस्तावेज़" },
  ledger: { en: "Work Ledger", hi: "कार्य खाता" },
  reconciliation: { en: "Reconciliation", hi: "मिलान" },
  analytics: { en: "Earnings Insights", hi: "कमाई विश्लेषण" },
  passport: { en: "Work Passport", hi: "कार्य पासपोर्ट" },
  assistant: { en: "AI Assistant", hi: "एआई सहायक" },
  profile: { en: "Profile", hi: "प्रोफ़ाइल" },
  privacy: { en: "Privacy Centre", hi: "गोपनीयता केंद्र" },
  myRecords: { en: "My Records", hi: "मेरे रिकॉर्ड" },
  sample: { en: "Sample Workspace", hi: "नमूना कार्यक्षेत्र" },
  sampleBanner: {
    en: "SAMPLE WORKSPACE — fictional demonstration data. It is kept separate from your real records.",
    hi: "नमूना कार्यक्षेत्र — काल्पनिक प्रदर्शन डेटा। यह आपके असली रिकॉर्ड से अलग रखा गया है।",
  },
  totalEarnings: { en: "Total earnings", hi: "कुल कमाई" },
  confirmedEarnings: { en: "Confirmed earnings", hi: "पुष्टि की गई कमाई" },
  pendingConfirmations: { en: "Pending confirmations", hi: "लंबित पुष्टि" },
  openDiscrepancies: { en: "Possible discrepancies", hi: "संभावित अंतर" },
  completeness: { en: "Record completeness", hi: "रिकॉर्ड पूर्णता" },
  recentDocs: { en: "Recent documents", hi: "हाल के दस्तावेज़" },
  recentRecords: { en: "Recent records", hi: "हाल के रिकॉर्ड" },
  upload: { en: "Upload document", hi: "दस्तावेज़ अपलोड करें" },
  review: { en: "Review & confirm", hi: "जाँचें और पुष्टि करें" },
  confirmAll: { en: "Confirm all records", hi: "सभी रिकॉर्ड की पुष्टि करें" },
  notifications: { en: "Notifications", hi: "सूचनाएँ" },
  markAllRead: { en: "Mark all read", hi: "सभी पढ़े गए" },
  downloadPassport: { en: "Download Passport PDF", hi: "पासपोर्ट पीडीएफ डाउनलोड करें" },
  ask: { en: "Ask about your earnings, discrepancies or missing documents…", hi: "अपनी कमाई, अंतर या छूटे दस्तावेज़ों के बारे में पूछें…" },
  send: { en: "Send", hi: "भेजें" },
  save: { en: "Save", hi: "सहेजें" },
  search: { en: "Search platform, file, month…", hi: "प्लेटफ़ॉर्म, फ़ाइल, महीना खोजें…" },
  getStarted: { en: "Get started free", hi: "मुफ़्त शुरू करें" },
  signIn: { en: "Sign in", hi: "साइन इन" },
  viewAll: { en: "View all", hi: "सभी देखें" },
  aiExtracted: { en: "AI Extracted", hi: "एआई द्वारा निकाला गया" },
  workerConfirmed: { en: "Worker Confirmed", hi: "कर्मी द्वारा पुष्टि" },
  officiallyVerified: { en: "Officially Verified", hi: "आधिकारिक रूप से सत्यापित" },
  exportData: { en: "Export my data", hi: "मेरा डेटा निर्यात करें" },
  deleteAll: { en: "Delete all data", hi: "सारा डेटा हटाएँ" },
  financialYear: { en: "Financial year", hi: "वित्तीय वर्ष" },
  allYears: { en: "All years", hi: "सभी वर्ष" },
  methodology: { en: "How we calculate", hi: "हम कैसे गणना करते हैं" },
  engagement: { en: "Engagement credits", hi: "जुड़ाव क्रेडिट" },
  platformWise: { en: "Platform-wise earnings", hi: "प्लेटफ़ॉर्म-वार कमाई" },
  monthly: { en: "Monthly earnings", hi: "मासिक कमाई" },
  signOut: { en: "Sign out", hi: "साइन आउट" },
  earningsLabel: { en: "Earnings", hi: "कमाई" },
  payoutLabel: { en: "Net payout", hi: "शुद्ध भुगतान" },
  daysLabel: { en: "Active days", hi: "सक्रिय दिन" },
  confirmedShort: { en: "confirmed", hi: "पुष्टि" },
  namaste: { en: "Namaste", hi: "नमस्ते" },
  dashboardSub: { en: "Here's your consolidated work record across platforms.", hi: "सभी प्लेटफ़ॉर्म पर आपका एकीकृत कार्य रिकॉर्ड।" },
  documentsSub: {
    en: "Smart Document Intelligence — upload statements, payout screenshots or CSV exports. AI extracts the values; you review and confirm.",
    hi: "स्मार्ट दस्तावेज़ इंटेलिजेंस — स्टेटमेंट, भुगतान स्क्रीनशॉट या CSV अपलोड करें। एआई मान निकालता है; आप जाँचकर पुष्टि करते हैं।",
  },
  ledgerSub: { en: "Universal Work Ledger — every record from every platform, linked to its source document.", hi: "सार्वभौमिक कार्य खाता — हर प्लेटफ़ॉर्म का हर रिकॉर्ड, उसके मूल दस्तावेज़ से जुड़ा।" },
  reconSub: {
    en: "The Reconciliation Engine checks your records for possible duplicates, missing periods and payout differences — with every calculation shown.",
    hi: "मिलान इंजन संभावित डुप्लिकेट, छूटी अवधि और भुगतान अंतर की जाँच करता है — हर गणना के साथ।",
  },
  analyticsSub: { en: "Earnings & Engagement Intelligence — platform-wise and monthly views of your own records.", hi: "कमाई और जुड़ाव विश्लेषण — आपके रिकॉर्ड का प्लेटफ़ॉर्म-वार और मासिक विवरण।" },
  passportSub: {
    en: "A professional PDF of your earnings, engagement records, platforms, source references, confirmation status and discrepancies.",
    hi: "आपकी कमाई, जुड़ाव रिकॉर्ड, प्लेटफ़ॉर्म, स्रोत संदर्भ, पुष्टि स्थिति और अंतर की पेशेवर पीडीएफ।",
  },
  assistantSub: {
    en: "Gemini-powered answers grounded only in your records, with source references. It won't invent figures or give legal advice.",
    hi: "Gemini आधारित उत्तर केवल आपके रिकॉर्ड से, स्रोत संदर्भ के साथ। यह आँकड़े नहीं गढ़ता और कानूनी सलाह नहीं देता।",
  },
  profileSub: { en: "These details appear on your Work Evidence Passport. Sign-in is managed securely by your Google account.", hi: "ये विवरण आपके कार्य पासपोर्ट पर दिखते हैं। साइन-इन आपके Google खाते से सुरक्षित है।" },
  privacySub: { en: "Privacy & Data Control Centre — see what is stored, export it, or delete it. You stay in control.", hi: "गोपनीयता और डेटा नियंत्रण केंद्र — देखें क्या संग्रहीत है, निर्यात करें या हटाएँ। नियंत्रण आपके पास है।" },
  dropHere: { en: "Drop your documents here", hi: "अपने दस्तावेज़ यहाँ डालें" },
  chooseFiles: { en: "Choose files", hi: "फ़ाइलें चुनें" },
  scanCamera: { en: "Scan with camera", hi: "कैमरे से स्कैन करें" },
  addRecord: { en: "Add record", hi: "रिकॉर्ड जोड़ें" },
  allPlatforms: { en: "All platforms", hi: "सभी प्लेटफ़ॉर्म" },
  openTab: { en: "Open", hi: "खुले" },
  reviewedTab: { en: "Reviewed", hi: "समीक्षित" },
  allTab: { en: "All", hi: "सभी" },
  markResolved: { en: "Mark resolved", hi: "हल हुआ चिह्नित करें" },
  notAnIssue: { en: "Not an issue", hi: "कोई समस्या नहीं" },
  reopen: { en: "Re-open", hi: "फिर खोलें" },
  deleteLabel: { en: "Delete", hi: "हटाएँ" },
  loading: { en: "Loading…", hi: "लोड हो रहा है…" },
  pdfLanguage: { en: "PDF language", hi: "पीडीएफ की भाषा" },
  qrNote: {
    en: "Each Passport gets a unique ID and a QR code. Anyone can scan it to confirm the file was issued by KaamKavach AI and not altered.",
    hi: "हर पासपोर्ट को एक विशिष्ट आईडी और क्यूआर कोड मिलता है। स्कैन करके कोई भी पुष्टि कर सकता है कि फ़ाइल कामकवच एआई से बनी है और बदली नहीं गई।",
  },
  uploadMissing: { en: "Upload missing document", hi: "छूटा दस्तावेज़ अपलोड करें" },
  loadError: { en: "Couldn't load this section. Please refresh or try again.", hi: "यह भाग लोड नहीं हो सका। कृपया रीफ़्रेश करें या फिर कोशिश करें।" },
} as const;

export type TKey = keyof typeof dict;

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: TKey) => string;
}
export { dict as I18N_DICT };
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem("kk_lang");
    const l: Lang = saved === "hi" || saved === "mr" ? saved : "en";
    document.documentElement.lang = l;
    return l;
  });
  current = lang;
  const setLang = (l: Lang) => {
    localStorage.setItem("kk_lang", l);
    document.documentElement.lang = l;
    current = l;
    setLangState(l);
  };
  const t = (k: TKey) => (lang === "mr" ? MR[k] : dict[k][lang]);
  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useI18n outside I18nProvider");
  return c;
}
