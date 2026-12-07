import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Sparkles, Loader2, TrendingUp, TrendingDown, Minus, Calculator, ArrowRight, FileText } from "lucide-react";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n, tr } from "@/lib/i18n";
import { fmtMonth, inr } from "@/lib/format";
import type { Insights, InsightSummary, InsightSummaryRequest } from "@/lib/types";
import { Panel, Skeleton } from "@/components/kk";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const pct = (v: number | null, digits = 1) => (v === null ? "—" : `${(v * 100).toFixed(digits)}%`);

function Change({ v, testId }: { v: number | null; testId: string }) {
  if (v === null) return <span data-testid={testId} className="text-stone-400">—</span>;
  const Icon = v > 0 ? TrendingUp : v < 0 ? TrendingDown : Minus;
  return (
    <span data-testid={testId} className={cn("inline-flex items-center gap-1 font-mono", v > 0 ? "text-emerald-700" : v < 0 ? "text-amber-700" : "text-stone-500")}>
      <Icon className="size-3.5" aria-hidden="true" />{v > 0 ? "+" : ""}{v.toFixed(1)}%
    </span>
  );
}

export function useInsights(fy: string) {
  const { ws, q } = useWs();
  return useQuery({ queryKey: ["insights", ws, fy], queryFn: () => apiGet<Insights>(q(`/insights?fy=${fy}`)) });
}

// Labelled estimate, always shown with its range, basis and method.
function ForecastCard({ f }: { f: NonNullable<Insights["forecast"]> }) {
  return (
    <div data-testid="forecast-card" className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-900" data-testid="forecast-estimate-label">{tr("Estimate")}</span>
        <span className="text-xs font-semibold text-amber-900" data-testid="forecast-confidence">{tr("Confidence")}: {tr(f.confidence)}</span>
      </div>
      <div className="mt-2 text-sm text-stone-700">{tr("Next month")} · {fmtMonth(f.month)}</div>
      <div className="font-mono text-3xl font-bold text-stone-900" data-testid="forecast-estimate">≈ {inr(f.estimate)}</div>
      <div className="text-sm text-stone-600" data-testid="forecast-range">{tr("Range")}: {inr(f.low)} – {inr(f.high)}</div>
      <p className="mt-2 text-xs leading-relaxed text-stone-600" data-testid="forecast-method">{tr(f.method)}</p>
    </div>
  );
}

function AiExplanation({ fy }: { fy: string }) {
  const { q, isSample } = useWs();
  const { lang } = useI18n();
  const m = useMutation({
    mutationFn: () => apiPost<InsightSummary>(q("/insights/summary"), { fy, language: lang } satisfies InsightSummaryRequest),
  });
  const lines = (m.data?.text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return (
    <div data-testid="ai-insight" className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-heading text-sm font-semibold text-stone-900">
          <Sparkles className="size-4 text-emerald-600" aria-hidden="true" />{tr("AI explanation of these figures")}
        </div>
        <Button size="sm" variant={m.data ? "outline" : "default"} onClick={() => m.mutate()} disabled={m.isPending} data-testid="ai-insight-generate"
          className="transition-transform active:scale-95">
          {m.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {m.data ? tr("Explain again") : tr("Explain with AI")}
        </Button>
      </div>
      {m.isError && <p className="mt-3 text-sm text-red-600" data-testid="ai-insight-error">{errorMessage(m.error, tr("AI insights are unavailable right now. The calculated figures below are still accurate."))}</p>}
      {!m.data && !m.isError && !m.isPending && (
        <p className="mt-2 text-sm text-stone-600" data-testid="ai-insight-hint">{tr("AI explains the calculated figures in your language, with sources. It never changes or adds numbers.")}</p>
      )}
      {m.isPending && <div className="mt-3 space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-4/6" /></div>}
      {m.data && (
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-stone-800" data-testid="ai-insight-text">
          {lines.map((l, i) => (
            <li key={i} className={cn(l.startsWith("•") ? "pl-1" : "font-medium")}>
              {l.split(/(\[[^\]]+\])/g).map((part, j) => part.startsWith("[") ? (
                <span key={j} className="mx-0.5 inline-flex items-center gap-1 rounded-md bg-stone-100 px-1.5 py-0.5 font-mono text-[11px] text-stone-600"><FileText className="size-3" />{part.slice(1, -1)}</span>
              ) : <span key={j}>{part}</span>)}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-stone-500" data-testid="ai-insight-disclaimer">
        {isSample ? `${tr("Sample workspace — fictional demonstration data.")} ` : ""}{tr("AI-written explanation of programmed calculations. Not an official document.")}
      </p>
    </div>
  );
}

export function FinancialInsights({ fy }: { fy: string }) {
  const { lang } = useI18n();
  const { ws } = useWs();
  const { data, isLoading, isError } = useInsights(fy);
  if (isLoading) return <Skeleton className="h-72" />;
  if (isError || !data) return <p className="text-sm text-red-600" data-testid="insights-error">{tr("Could not load insights.")}</p>;
  if (data.months.length === 0) return null;
  const months = [...data.months].reverse();
  return (
    <Panel testId="financial-insights-panel" title={<span className="flex items-center gap-2"><Calculator className="size-4 text-emerald-600" />{tr("Financial insights")}</span>}
      action={data.open_findings > 0 ? (
        <Link to="/app/reconciliation" data-testid="insights-findings-link" className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline">
          {tr(`${data.open_findings} finding(s) to review`)}<ArrowRight className="size-3" />
        </Link>
      ) : undefined}>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          {/* Re-mount on language/workspace/year change so an old-language explanation is never shown */}
          <AiExplanation key={`${lang}-${ws}-${fy}`} fy={fy} />
          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="w-full min-w-[520px] text-sm" data-testid="monthly-insights-table">
              <thead className="bg-stone-50 text-left text-xs text-stone-500">
                <tr><th className="px-3 py-2">{tr("Month")}</th><th className="px-3 py-2 text-right">{tr("Earnings")}</th><th className="px-3 py-2">{tr("Change")}</th>
                  <th className="px-3 py-2">{tr("Deduction share")}</th><th className="px-3 py-2">{tr("Top platform")}</th><th className="px-3 py-2">{tr("Reviewed")}</th></tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month} className="border-t border-stone-100" data-testid={`month-insight-${m.month}`}>
                    <td className="px-3 py-2 font-medium text-stone-800">{fmtMonth(m.month)}</td>
                    <td className="px-3 py-2 text-right font-mono">{inr(m.earnings)}</td>
                    <td className="px-3 py-2"><Change v={m.change_pct} testId={`month-change-${m.month}`} /></td>
                    <td className="px-3 py-2 font-mono text-stone-700">{pct(m.deduction_rate)}</td>
                    <td className="px-3 py-2 text-stone-700">{m.top_platform}</td>
                    <td className="px-3 py-2 font-mono text-stone-600">{Math.round(m.confirmed_share * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-stone-500">{tr("Change compares each month with the previous month that has records. Records are assigned to the month their period starts.")}</p>
        </div>
        <div className="space-y-4 lg:col-span-2">
          {data.forecast ? <ForecastCard f={data.forecast} /> : (
            <p className="rounded-xl bg-stone-50 p-4 text-sm text-stone-600" data-testid="forecast-unavailable">{tr("An estimate needs records from at least 2 months.")}</p>
          )}
          <div className="rounded-2xl border border-stone-200 p-4" data-testid="platform-compare">
            <div className="mb-2 text-sm font-semibold text-stone-800">{tr("Platform comparison")}</div>
            <ul className="space-y-3">
              {data.platforms.map((p) => (
                <li key={p.platform} data-testid={`platform-compare-${p.platform}`}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-stone-800">{p.platform}</span>
                    <span className="font-mono text-stone-900">{inr(p.earnings)} · {p.share_pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full bg-emerald-600 transition-[width] duration-700" style={{ width: `${p.share_pct}%` }} /></div>
                  <div className="mt-1 flex justify-between text-[11px] text-stone-500">
                    <span>{tr("Per active day")}: {p.per_active_day === null ? "—" : inr(p.per_active_day)}</span>
                    <span>{tr("Deduction share")}: {pct(p.deduction_rate)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Panel>
  );
}

// Compact personalised summary for the Dashboard.
export function InsightStrip() {
  const { data } = useInsights("all");
  const last = data?.months[data.months.length - 1];
  if (!data || !last) return null;
  return (
    <Link to="/app/analytics" data-testid="dashboard-insight-strip"
      className="group flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-stone-200 bg-white px-5 py-4 shadow-sm transition-[border-color,box-shadow] hover:border-emerald-300 hover:shadow-md">
      <span className="flex items-center gap-2 text-sm font-semibold text-stone-900"><Sparkles className="size-4 text-emerald-600" />{tr("Your latest month")}</span>
      <span className="text-sm text-stone-600" data-testid="insight-strip-latest">{fmtMonth(last.month)}: <b className="font-mono text-stone-900">{inr(last.earnings)}</b></span>
      <span className="text-sm text-stone-600">{tr("vs previous")}: <Change v={last.change_pct} testId="insight-strip-change" /></span>
      {data.forecast && (
        <span className="text-sm text-stone-600" data-testid="insight-strip-forecast">
          <span className="mr-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">{tr("Estimate")}</span>
          {fmtMonth(data.forecast.month)} ≈ <b className="font-mono text-stone-900">{inr(data.forecast.estimate)}</b>
        </span>
      )}
      <ArrowRight className="ml-auto size-4 text-stone-400 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
