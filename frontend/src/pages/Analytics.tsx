import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Wallet, CheckCircle2, CalendarDays, Layers, BookOpen, Info } from "lucide-react";
import { apiGet } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n } from "@/lib/i18n";
import { PLATFORM_COLORS, fmtMonth, inr } from "@/lib/format";
import type { Analytics as AnalyticsData } from "@/lib/types";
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
  const { t } = useI18n();
  const [fy, setFy] = useState("all");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["analytics", ws, fy],
    queryFn: () => apiGet<AnalyticsData>(q(`/analytics?fy=${fy}`)),
  });
  const platforms = data?.by_platform.map((p) => p.platform) ?? [];
  const monthly = useMemo(() => (data?.by_month ?? []).map((m) => ({ month: fmtMonth(m.month), ...m.by_platform })), [data]);
  const e = data?.engagement;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("analytics")}
        subtitle="Earnings & Engagement Intelligence — platform-wise and monthly views of your own records."
        actions={<FySelect value={fy} onChange={setFy} options={data?.available_fys ?? []} testId="analytics-fy-filter" />}
      />
      {isError && <p className="text-sm text-red-600" data-testid="analytics-error">Couldn't load analytics.</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading || !data ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />) : (
          <>
            <StatCard testId="analytics-total" label={t("totalEarnings")} value={inr(data.total_earnings)} hint={`${data.record_count} records`} icon={<Wallet className="size-4" />} accent="navy" />
            <StatCard testId="analytics-confirmed" label={t("confirmedEarnings")} value={inr(data.confirmed_earnings)} hint={`${inr(data.pending_earnings)} awaiting confirmation`} icon={<CheckCircle2 className="size-4" />} accent="teal" />
            <StatCard testId="analytics-payout" label="Reported net payouts" value={inr(data.total_net_payout)} hint="As stated in documents" icon={<Layers className="size-4" />} accent="blue" />
            <StatCard testId="analytics-days" label={t("engagement")} value={`${data.engagement.total_active_days} days`} hint={`${data.engagement.confirmed_active_days} confirmed · ${data.engagement.total_tasks} tasks`} icon={<CalendarDays className="size-4" />} accent="amber" />
          </>
        )}
      </div>

      {data && data.record_count === 0 ? (
        <EmptyState testId="analytics-empty" title="No records for this period" body="Upload and confirm documents to see your earnings analytics." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Panel title={t("monthly")} className="lg:col-span-2" testId="analytics-monthly-chart">
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly} margin={{ left: 0, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748B" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `₹${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(value: number, name: string) => [inr(value), name]} contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0" }} cursor={{ fill: "rgba(37,99,235,0.06)" }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {platforms.map((p, i) => <Bar key={p} dataKey={p} stackId="a" fill={PLATFORM_COLORS[i % PLATFORM_COLORS.length]} radius={i === platforms.length - 1 ? [6, 6, 0, 0] : 0} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title={t("platformWise")} testId="analytics-platform-chart">
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data?.by_platform ?? []} dataKey="earnings" nameKey="platform" innerRadius={50} outerRadius={80} paddingAngle={3}>
                      {(data?.by_platform ?? []).map((p, i) => <Cell key={p.platform} fill={PLATFORM_COLORS[i % PLATFORM_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(value: number, name: string) => [inr(value), name]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="mt-3 space-y-2">
                {data?.by_platform.map((p, i) => (
                  <li key={p.platform} className="flex items-center justify-between text-sm" data-testid={`analytics-platform-row-${i}`}>
                    <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: PLATFORM_COLORS[i % PLATFORM_COLORS.length] }} />{p.platform}</span>
                    <span className="font-mono font-semibold">{inr(p.earnings)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Panel title={`${t("engagement")} summary`} testId="engagement-panel">
              {e && (
                <div className="space-y-4">
                  <div className="space-y-3">
                    {data?.by_platform.map((p, i) => (
                      <div key={p.platform}>
                        <div className="flex justify-between text-xs"><span className="font-medium">{p.platform}</span><span className="font-mono">{p.active_days} days · {p.tasks_completed} tasks</span></div>
                        <div className="mt-1 h-2 rounded-full bg-slate-100">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, (p.active_days / e.reference_single_platform_days) * 100)}%`, background: PLATFORM_COLORS[i % PLATFORM_COLORS.length] }} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600" data-testid="engagement-reference">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-800"><Info className="size-3.5" /> Reference only</div>
                    Recorded: <b>{e.total_active_days}</b> active days across <b>{e.platforms_engaged}</b> platform(s) (highest on one platform: {e.max_days_single_platform}). Reference thresholds cited in draft rules: {e.reference_single_platform_days} days with one aggregator / {e.reference_multi_platform_days} days across aggregators. {e.note}
                  </div>
                </div>
              )}
            </Panel>
            <Panel title={<span className="flex items-center gap-2"><BookOpen className="size-4 text-blue-600" /> {t("methodology")}</span>} testId="methodology-panel">
              <ol className="space-y-2.5 text-sm text-slate-600">
                {data?.methodology.map((m, i) => (
                  <li key={i} className="flex gap-2.5"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-blue-50 font-mono text-[10px] font-bold text-blue-700">{i + 1}</span>{m}</li>
                ))}
              </ol>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
