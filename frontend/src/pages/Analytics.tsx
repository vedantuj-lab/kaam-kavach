import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Wallet, CheckCircle2, CalendarDays, Layers, BookOpen, Info, X, Sparkles, FileText } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

type Metric = "earnings" | "payout" | "days";
import { apiGet } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n, tr } from "@/lib/i18n";
import { PLATFORM_COLORS, fmtMonth, inr } from "@/lib/format";
import type { Analytics as AnalyticsData, InsightsOut } from "@/lib/types";
import { EmptyState, PageHeader, Panel, Skeleton, StatCard } from "@/components/kk";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function FySelect({ value, onChange, options, testId }: { value: string; onChange: (v: string) => void; options: string[]; testId: string }) {
  const { t } = useI18n();
  return (
    <Select value={value} onValueChange={(v: string) => onChange(v)}>
      <SelectTrigger className="w-44 bg-white" data-testid={testId}>
        <SelectValue>{(v) => (v === "all" ? t("allYears") : `FY ${v as string}`)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{t("allYears")}</SelectItem>
        {options.map((f) => <SelectItem key={f} value={f}>FY {f}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export default function Analytics() {
  const { ws, q } = useWs();
  const { t, lang } = useI18n();
  const [fy, setFy] = useState("all");
  const [metric, setMetric] = useState<Metric>("earnings");
  const [focus, setFocus] = useState<string | null>(null);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["analytics", ws, fy],
    queryFn: () => apiGet<AnalyticsData>(q(`/analytics?fy=${fy}`)),
  });
  const { data: insights } = useQuery({
    queryKey: ["insights", ws, lang],
    queryFn: () => apiGet<InsightsOut>(q(`/insights?lang=${lang}`)),
    staleTime: 60_000,
  });
  const platforms = data?.by_platform.map((p) => p.platform) ?? [];
  const monthly = useMemo(
    () =>
      (data?.by_month ?? []).map((m) => ({
        month: fmtMonth(m.month),
        ...(metric === "earnings" ? m.by_platform : metric === "payout" ? m.payout_by_platform : m.days_by_platform),
      })),
    [data, metric],
  );
  const fmtVal = (v: number) => (metric === "days" ? `${v} days` : inr(v));
  const toggleFocus = (p: string) => setFocus((f) => (f === p ? null : p));
  const e = data?.engagement;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("analytics")}
        subtitle={t("analyticsSub")}
        actions={<FySelect value={fy} onChange={setFy} options={data?.available_fys ?? []} testId="analytics-fy-filter" />}
      />
      {isError && <p className="text-sm text-red-600" data-testid="analytics-error">{t("loadError")}</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading || !data ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />) : (
          <>
            <StatCard testId="analytics-total" label={t("totalEarnings")} value={inr(data.total_earnings)} hint={tr(`${data.record_count} records`)} icon={<Wallet className="size-4" />} accent="navy" />
            <StatCard testId="analytics-confirmed" label={t("confirmedEarnings")} value={inr(data.confirmed_earnings)} hint={tr(`${inr(data.pending_earnings)} awaiting confirmation`)} icon={<CheckCircle2 className="size-4" />} accent="teal" />
            <StatCard testId="analytics-payout" label="Reported net payouts" value={inr(data.total_net_payout)} hint="As stated in documents" icon={<Layers className="size-4" />} accent="blue" />
            <StatCard testId="analytics-days" label={t("engagement")} value={`${data.engagement.total_active_days} days`} hint={tr(`${data.engagement.confirmed_active_days} confirmed · ${data.engagement.total_tasks} tasks`)} icon={<CalendarDays className="size-4" />} accent="amber" />
          </>
        )}
      </div>

      {data && data.excluded_duplicates > 0 && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-stone-700" data-testid="analytics-duplicates-note">
          {tr(`${data.excluded_duplicates} possible duplicate record(s) are counted only once until you review them in Reconciliation.`)}
        </p>
      )}
      {data && data.record_count > 0 && (
        <Panel title={tr("Earnings estimate")} testId="forecast-panel" className="border-dashed">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <div className="text-xs font-medium text-stone-500">{tr("Average per recorded month")}</div>
              <div className="mt-1 font-mono text-xl font-bold text-stone-900" data-testid="forecast-average">{inr(data.forecast.average_monthly)}</div>
            </div>
            <div>
              <div className="text-xs font-medium text-stone-500">{tr("Estimated next month")}</div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-700" data-testid="forecast-next-month">{inr(data.forecast.estimated_next_month)}</div>
            </div>
            <div>
              <div className="text-xs font-medium text-stone-500">{tr("Projected financial-year total")}</div>
              <div className="mt-1 font-mono text-xl font-bold text-stone-900" data-testid="forecast-fy-total">
                {data.forecast.projected_fy_total != null ? inr(data.forecast.projected_fy_total) : "—"}
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-stone-500" data-testid="forecast-note">
            {tr(`Based on ${data.forecast.months_with_records} month(s) of your records.`)} {tr(data.forecast.note)}
          </p>
        </Panel>
      )}
      {insights && insights.insights.length > 0 && (
        <Panel title={tr("AI work insights")} testId="insights-panel">
          <p className="mb-4 rounded-xl bg-emerald-50/60 p-3 text-sm leading-relaxed text-stone-700" data-testid="insights-summary">
            <Sparkles className="mr-1.5 inline size-4 text-emerald-600" aria-hidden="true" />
            {insights.summary}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {insights.insights.map((i, idx) => (
              <div key={idx} className="rounded-xl border border-stone-200 bg-stone-50/60 p-4" data-testid={`insight-${idx}`}>
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-semibold text-stone-900">{tr(i.title)}</h4>
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500 ring-1 ring-stone-200">
                    {tr("rule-based")}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{tr(i.body)}</p>
                {i.sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {i.sources.slice(0, 4).map((s) => (
                      <span key={s} className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-white px-2 py-0.5 text-[10px] text-stone-500">
                        <FileText className="size-2.5" /> {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-stone-400">{tr("Insights are generated from your own records by fixed rules — they are observations, not predictions or eligibility scores.")}</p>
        </Panel>
      )}
      {data && data.record_count === 0 ? (
        <EmptyState testId="analytics-empty" title={tr("No records for this period")} body="Upload and confirm documents to see your earnings analytics." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Panel
              title={t("monthly")}
              className="lg:col-span-2"
              testId="analytics-monthly-chart"
              action={
                <Tabs value={metric} onValueChange={(v) => setMetric(String(v) as Metric)}>
                  <TabsList data-testid="analytics-metric-tabs">
                    <TabsTrigger value="earnings" data-testid="analytics-metric-earnings">{t("earningsLabel")}</TabsTrigger>
                    <TabsTrigger value="payout" data-testid="analytics-metric-payout">{t("payoutLabel")}</TabsTrigger>
                    <TabsTrigger value="days" data-testid="analytics-metric-days">{t("daysLabel")}</TabsTrigger>
                  </TabsList>
                </Tabs>
              }
            >
              {focus && (
                <button onClick={() => setFocus(null)} data-testid="analytics-clear-focus" className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100">
                  {focus} <X className="size-3" aria-hidden="true" />
                </button>
              )}
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly} margin={{ left: 0, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E0D2" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#78716C" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#78716C" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => (metric === "days" ? String(v) : `₹${(v / 1000).toFixed(0)}k`)} />
                    <Tooltip formatter={(value: number, name: string) => [fmtVal(value), name]} contentStyle={{ borderRadius: 12, border: "1px solid #E7E0D2" }} cursor={{ fill: "rgba(4,120,87,0.06)" }} />
                    <Legend wrapperStyle={{ fontSize: 12, cursor: "pointer" }} onClick={(e: { dataKey?: unknown }) => typeof e.dataKey === "string" && toggleFocus(e.dataKey)} />
                    {platforms.map((p, i) => (
                      <Bar key={p} dataKey={p} stackId="a" fill={PLATFORM_COLORS[i % PLATFORM_COLORS.length]} fillOpacity={focus && focus !== p ? 0.18 : 1}
                        radius={i === platforms.length - 1 ? [6, 6, 0, 0] : 0} onClick={() => toggleFocus(p)} style={{ cursor: "pointer" }} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title={t("platformWise")} testId="analytics-platform-chart">
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data?.by_platform ?? []} dataKey="earnings" nameKey="platform" innerRadius={50} outerRadius={80} paddingAngle={3}
                      onClick={(_: unknown, i: number) => { const p = data?.by_platform[i]; if (p) toggleFocus(p.platform); }} style={{ cursor: "pointer" }}>
                      {(data?.by_platform ?? []).map((p, i) => (
                        <Cell key={p.platform} fill={PLATFORM_COLORS[i % PLATFORM_COLORS.length]} fillOpacity={focus && focus !== p.platform ? 0.25 : 1} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number, name: string) => [inr(value), name]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-3 space-y-2">
                {data?.by_platform.map((p, i) => (
                  <li key={p.platform}>
                    <button
                      onClick={() => toggleFocus(p.platform)}
                      data-testid={`analytics-platform-row-${i}`}
                      className={cn("flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-stone-50", focus === p.platform && "bg-emerald-50")}
                    >
                      <span className="flex items-center gap-2 text-left"><span className="size-2.5 shrink-0 rounded-full" style={{ background: PLATFORM_COLORS[i % PLATFORM_COLORS.length] }} />{p.platform}</span>
                      <span className="text-right">
                        <span className="block font-mono font-semibold">{inr(p.earnings)}</span>
                        <span className="block text-[11px] text-stone-500">{data.total_earnings ? Math.round((p.earnings / data.total_earnings) * 100) : 0}% · {inr(p.confirmed_earnings)} {t("confirmedShort")}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Panel title={`${t("engagement")} ${tr("summary")}`} testId="engagement-panel">
              {e && (
                <div className="space-y-4">
                  <div className="space-y-3">
                    {data?.by_platform.map((p, i) => (
                      <div key={p.platform}>
                        <div className="flex justify-between text-xs"><span className="font-medium">{p.platform}</span><span className="font-mono">{p.active_days} days · {p.tasks_completed} tasks</span></div>
                        <div className="mt-1 h-2 rounded-full bg-stone-100">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, (p.active_days / e.reference_single_platform_days) * 100)}%`, background: PLATFORM_COLORS[i % PLATFORM_COLORS.length] }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl bg-stone-50 p-3 text-xs text-stone-600" data-testid="engagement-reference">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-stone-800"><Info className="size-3.5" />{" "}{tr("Reference only")}</div>{tr("Recorded:")}{" "}<b>{e.total_active_days}</b>{" "}{tr("active days across")}{" "}<b>{e.platforms_engaged}</b> {tr("platform(s)")} ({tr("highest on one platform:")} {e.max_days_single_platform}). {tr("Reference thresholds cited in draft rules:")} {e.reference_single_platform_days} {tr("days with one aggregator")} / {e.reference_multi_platform_days} {tr("days across aggregators")}. {tr(e.note)}
                  </div>
                </div>
              )}
            </Panel>
            <Panel title={<span className="flex items-center gap-2"><BookOpen className="size-4 text-emerald-600" /> {t("methodology")}</span>} testId="methodology-panel">
              <ol className="space-y-2.5 text-sm text-stone-600">
                {data?.methodology.map((m, i) => (
                  <li key={i} className="flex gap-2.5"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-50 font-mono text-[10px] font-bold text-emerald-700">{i + 1}</span>{tr(m)}</li>
                ))}
              </ol>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
