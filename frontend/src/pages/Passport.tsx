import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileBadge2, Download, Loader2, ShieldAlert, CheckCircle2, AlertTriangle, QrCode } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiGet, downloadFile, errorMessage } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n, tr, LANGS, type Lang } from "@/lib/i18n";
import { inr } from "@/lib/format";
import type { Analytics, Discrepancy } from "@/lib/types";
import { PageHeader, Panel, Skeleton } from "@/components/kk";
import { Button } from "@/components/ui/button";
import { FySelect } from "@/pages/Analytics";

export default function Passport() {
  const { ws, q, isSample } = useWs();
  const { t, lang } = useI18n();
  const [fy, setFy] = useState("all");
  const [pdfLang, setPdfLang] = useState<Lang>(lang);
  useEffect(() => setPdfLang(lang), [lang]);
  const a = useQuery({ queryKey: ["analytics", ws, fy], queryFn: () => apiGet<Analytics>(q(`/analytics?fy=${fy}`)) });
  const d = useQuery({ queryKey: ["discrepancies", ws], queryFn: () => apiGet<Discrepancy[]>(q("/discrepancies")) });
  const dl = useMutation({
    mutationFn: () =>
      downloadFile(
        q(`/passport.pdf?fy=${fy}&lang=${pdfLang}&base=${encodeURIComponent(window.location.origin)}`),
        `KaamKavach_Passport${isSample ? "_SAMPLE" : ""}_${fy}${pdfLang === "en" ? "" : "_" + pdfLang.toUpperCase()}.pdf`,
      ),
    onSuccess: () => toast.success(tr("Work Evidence Passport downloaded")),
    onError: (e) => toast.error(errorMessage(e, tr("Could not generate the PDF"))),
  });
  const data = a.data;
  const open = (d.data ?? []).filter((x) => x.status === "open").length;
  const pending = data ? data.pending_earnings : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("passport")}
        subtitle={t("passportSub")}
        actions={<FySelect value={fy} onChange={setFy} options={data?.available_fys ?? []} testId="passport-fy-filter" />}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="relative overflow-hidden rounded-3xl bg-[#1C1917] p-6 text-white shadow-xl sm:p-8" data-testid="passport-preview">
          <div className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-emerald-600/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-10 size-64 rounded-full bg-amber-500/20 blur-3xl" />
          <div className="relative">
            {isSample && <div className="mb-4 inline-block rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold text-amber-950">{tr("SAMPLE — FICTIONAL DATA")}</div>}
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-widest text-amber-300">KaamKavach AI</div>
                <h2 className="mt-1 font-heading text-2xl font-bold">{tr("Work Evidence Passport")}</h2>
                <p className="text-sm text-stone-400">{fy === "all" ? tr("All financial years") : tr(`Financial year ${fy}`)}</p>
              </div>
              <FileBadge2 className="size-10 text-emerald-300" aria-hidden="true" />
            </div>
            {a.isLoading || !data ? <Skeleton className="mt-6 h-40 bg-white/10" /> : (
              <>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[["Total earnings", inr(data.total_earnings)], ["Confirmed", inr(data.confirmed_earnings)], ["Active days", String(data.engagement.total_active_days)]].map(([k, v]) => (
                    <div key={k} className="rounded-2xl border border-white/10 bg-white/5 p-3">
                      <div className="text-[11px] text-stone-400">{tr(k)}</div>
                      <div className="mt-1 font-mono text-lg font-bold" data-testid={`passport-preview-${k.toLowerCase().replace(/ /g, "-")}`}>{v}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 space-y-2">
                  {data.by_platform.map((p) => (
                    <div key={p.platform} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-sm">
                      <span>{p.platform}</span>
                      <span className="font-mono">{inr(p.earnings)} <span className="text-xs text-stone-400">· {p.records} rec</span></span>
                    </div>
                  ))}
                  {data.by_platform.length === 0 && <p className="text-sm text-stone-400">{tr("No records yet — your passport will be empty.")}</p>}
                </div>
              </>
            )}
            <p className="mt-5 text-[11px] leading-relaxed text-stone-400">{tr("Not an official government certificate. Compiled from worker-provided documents.")}</p>
          </div>
        </div>

        <div className="space-y-4">
          <Panel title={tr("What's included")} testId="passport-checklist">
            <ul className="space-y-2.5 text-sm">
              {[
                ["Earnings summary & platform-wise totals", true],
                ["Engagement records with source document & page", true],
                ["Confirmation status for every record", true],
                [open ? `${open} open possible discrepancy(ies) — listed transparently` : "Discrepancies (none open)", open === 0],
                [pending ? `${inr(pending)} still AI Extracted — confirm for a stronger record` : "All records confirmed", pending === 0],
                ["Methodology & disclaimer", true],
              ].map(([label, ok]) => (
                <li key={label as string} className="flex items-start gap-2">
                  {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />}
                  <span className="text-stone-700">{tr(label as string)}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <div className="rounded-2xl border border-stone-200 bg-white p-4" data-testid="passport-language">
            <div className="mb-2 text-sm font-semibold text-stone-800">{t("pdfLanguage")}</div>
            <div className="grid grid-cols-3 gap-2">
              {LANGS.map(({ code: l, label }) => (
                <button
                  key={l}
                  onClick={() => setPdfLang(l)}
                  data-testid={`passport-language-${l}`}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-sm font-semibold transition-colors",
                    pdfLang === l ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-stone-200 text-stone-600 hover:border-emerald-300",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Button size="lg" className="h-12 w-full rounded-full text-base" onClick={() => dl.mutate()} disabled={dl.isPending || !data} data-testid="passport-download-button">
            {dl.isPending ? <Loader2 className="size-5 animate-spin" /> : <Download className="size-5" />} {dl.isPending ? tr("Generating PDF…") : t("downloadPassport")}
          </Button>
          <div className="flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900" data-testid="passport-disclaimer">
            <ShieldAlert className="size-4 shrink-0" />{tr("This Passport is a personal record of documents you provided, extracted with AI and reviewed by you. It is not an official government certificate and does not guarantee eligibility for any benefit, loan or scheme.")}</div>
          <p className="flex items-center gap-1.5 text-xs text-stone-500"><QrCode className="size-3.5 shrink-0" /> {t("qrNote")}</p>
        </div>
      </div>
    </div>
  );
}
