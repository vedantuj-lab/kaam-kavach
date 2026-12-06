import { createContext, useContext, useState, type ReactNode } from "react";

export type Lang = "en" | "hi";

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
} as const;

export type TKey = keyof typeof dict;

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (k: TKey) => string;
}
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem("kk_lang") as Lang | null) ?? "en");
  const setLang = (l: Lang) => {
    localStorage.setItem("kk_lang", l);
    document.documentElement.lang = l;
    setLangState(l);
  };
  const t = (k: TKey) => dict[k][lang];
  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useI18n outside I18nProvider");
  return c;
}
