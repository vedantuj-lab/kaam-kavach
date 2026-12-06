export const inr = (v: number) =>
  "₹" + Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const fmtDate = (iso: string) => {
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

export const fmtMonth = (ym: string) => {
  const d = new Date(ym + "-01T00:00:00");
  return d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
};

export const pct = (v: number | null | undefined) => `${Math.round((v ?? 0) * 100)}%`;

export const earningsOf = (r: { gross_earnings: number; incentives: number; deductions: number }) =>
  Math.round((r.gross_earnings + r.incentives - r.deductions) * 100) / 100;

export const PLATFORM_COLORS = ["#2563EB", "#0D9488", "#0B132B", "#38BDF8", "#F59E0B", "#8B5CF6", "#EC4899"];
