// Dates follow the UI language saved by the i18n provider (localStorage "kk_lang").
const dateLocale = () => {
  const l = localStorage.getItem("kk_lang");
  return l === "hi" ? "hi-IN" : l === "mr" ? "mr-IN" : "en-IN";
};

export const inr = (v: number) =>
  "₹" + Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const fmtDate = (iso: string) => {
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  return d.toLocaleDateString(dateLocale(), { day: "2-digit", month: "short", year: "numeric" });
};

export const fmtMonth = (ym: string) => {
  const d = new Date(ym + "-01T00:00:00");
  return d.toLocaleDateString(dateLocale(), { month: "short", year: "2-digit" });
};

export const pct = (v: number | null | undefined) => `${Math.round((v ?? 0) * 100)}%`;

export const earningsOf = (r: { gross_earnings: number; incentives: number; deductions: number }) =>
  Math.round((r.gross_earnings + r.incentives - r.deductions) * 100) / 100;

export const PLATFORM_COLORS = ["#047857", "#D97706", "#1C1917", "#34D399", "#B45309", "#78716C", "#A8A29E"];
