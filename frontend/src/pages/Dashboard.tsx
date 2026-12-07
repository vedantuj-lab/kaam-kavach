import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useUser } from "@clerk/react";
import { Wallet, CheckCircle2, Clock3, AlertTriangle, ArrowRight, FileUp, FileText, Layers } from "lucide-react";
import { apiGet } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n, tr } from "@/lib/i18n";
import { earningsOf, fmtDate, inr } from "@/lib/format";
import type { Dashboard as DashboardData } from "@/lib/types";
import { InsightStrip } from "@/components/Insights";
import { DocStatusBadge, EmptyState, PageHeader, Panel, Skeleton, StatCard, StatusBadge } from "@/components/kk";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function CompletenessRing({ score }: { score: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-36 place-items-center" data-testid="completeness-ring">
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#E7E0D2" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="url(#kkg)" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} style={{ transition: "stroke-dashoffset 0.8s ease" }} />
        <defs>
          <linearGradient id="kkg" x1="0" x2="1"><stop offset="0%" stopColor="#047857" /><stop offset="100%" stopColor="#059669" /></linearGradient>
        </defs>
      </svg>
      <div className="text-center">
        <div className="font-mono text-3xl font-bold text-stone-900" data-testid="completeness-score">{Math.round(score)}</div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">{tr("of 100")}</div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { ws, q, isSample } = useWs();
  const { t } = useI18n();
  const { user } = useUser();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["dashboard", ws],
    queryFn: () => apiGet<DashboardData>(q("/dashboard")),
  });
  const name = isSample ? "Sample Worker" : user?.firstName ?? "there";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${t("namaste")}, ${name}`}
        subtitle={t("dashboardSub")}
        actions={
          !isSample && (
            <Link to="/app/documents" data-testid="dashboard-upload-cta" className={cn(buttonVariants(), "rounded-full")}>
              <FileUp className="size-4" /> {t("upload")}
            </Link>
          )
        }
      />
      {isError && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" data-testid="dashboard-error">{t("loadError")}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading || !data ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)
        ) : (
          <>
            <StatCard testId="stat-total-earnings" label={t("totalEarnings")} value={inr(data.total_earnings)} hint={tr(`${data.platforms} platform(s) · ${data.documents} document(s)`)} icon={<Wallet className="size-4" />} accent="navy" />
            <StatCard testId="stat-confirmed-earnings" label={t("confirmedEarnings")} value={inr(data.confirmed_earnings)} hint={tr("Reviewed by you")} icon={<CheckCircle2 className="size-4" />} accent="teal" />
            <StatCard testId="stat-pending-confirmations" label={t("pendingConfirmations")} value={data.pending_confirmations} hint={<Link to="/app/ledger?status=ai_extracted" className="text-emerald-600 hover:underline">{tr("Review now →")}</Link>} icon={<Clock3 className="size-4" />} accent="blue" />
            <StatCard testId="stat-open-discrepancies" label={t("openDiscrepancies")} value={data.open_discrepancies} hint={<Link to="/app/reconciliation" className="text-emerald-600 hover:underline">{tr("Open reconciliation →")}</Link>} icon={<AlertTriangle className="size-4" />} accent="amber" />
          </>
        )}
      </div>

      <InsightStrip />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Panel title={t("completeness")} testId="completeness-panel" className="lg:col-span-1">
          {data ? (
            <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
              <CompletenessRing score={data.completeness_score} />
              <ul className="w-full space-y-2.5">
                {data.completeness.map((c, i) => (
                  <li key={c.label} data-testid={`completeness-item-${i}`}>
                    <div className="flex justify-between text-xs"><span className="font-medium text-stone-700">{tr(c.label)}</span><span className="font-mono text-stone-500">{c.score}/{c.max}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-stone-100"><div className="h-full rounded-full bg-gradient-to-r from-[#047857] to-[#059669]" style={{ width: `${(c.score / c.max) * 100}%` }} /></div>
                    <div className="mt-0.5 text-[11px] text-stone-400">{tr(c.hint)}</div>
                  </li>
                ))}
              </ul>
            </div>
          ) : <Skeleton className="h-48" />}
          {data && (
            <p className="mt-4 border-t pt-3 text-[11px] leading-relaxed text-stone-400" data-testid="completeness-note">
              {tr("This score reflects how complete your documentation is — it is not a work-performance score or a government eligibility score.")}
            </p>
          )}
        </Panel>

        <Panel title={tr("Discrepancy alerts")} testId="discrepancy-alerts-panel" className="lg:col-span-2" action={<Link to="/app/reconciliation" className="text-xs font-semibold text-emerald-600 hover:underline" data-testid="alerts-view-all">{t("viewAll")}</Link>}>
          {data && data.discrepancy_alerts.length === 0 && <p className="py-6 text-center text-sm text-stone-500" data-testid="no-alerts">{tr("No open discrepancies. 🎉")}</p>}
          <div className="space-y-3">
            {data?.discrepancy_alerts.map((d) => (
              <Link to="/app/reconciliation" key={d.id} data-testid={`alert-${d.id}`} className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 transition-colors hover:bg-amber-50">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-stone-900">{tr(d.title)}</span>
                    <span className="font-mono text-sm font-bold text-amber-700">{inr(d.amount)}</span>
                  </div>
                  <div className="text-xs text-stone-600">{d.platform} · {d.period}</div>
                  <div className="mt-1 text-xs text-stone-500">{tr(d.calculation)}</div>
                </div>
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title={t("recentDocs")} testId="recent-documents-panel" action={<Link to="/app/documents" className="text-xs font-semibold text-emerald-600 hover:underline">{t("viewAll")}</Link>}>
          {data && data.recent_documents.length === 0 && (
            <EmptyState testId="dashboard-empty-docs" title={tr("No documents yet")} body="Upload a platform statement, payout screenshot or CSV to start your work record."
              action={<Link to="/app/documents" className={cn(buttonVariants(), "rounded-full")}>{t("upload")}</Link>} />
          )}
          <ul className="divide-y">
            {data?.recent_documents.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-3" data-testid={`recent-doc-${d.id}`}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><FileText className="size-4" /></span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-stone-900">{d.filename}</div>
                    <div className="text-xs text-stone-500">{d.platform_detected ?? "—"} · {d.record_count} record(s)</div>
                  </div>
                </div>
                <DocStatusBadge status={d.status} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={t("recentRecords")} testId="recent-records-panel" action={<Link to="/app/ledger" className="text-xs font-semibold text-emerald-600 hover:underline">{t("viewAll")}</Link>}>
          {data && data.recent_records.length === 0 && <p className="py-6 text-center text-sm text-stone-500">{tr("Records appear here after extraction.")}</p>}
          <ul className="divide-y">
            {data?.recent_records.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3" data-testid={`recent-record-${r.id}`}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Layers className="size-4" /></span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-stone-900">{r.platform}</div>
                    <div className="text-xs text-stone-500">{fmtDate(r.period_start)} – {fmtDate(r.period_end)}</div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="font-mono text-sm font-bold">{inr(earningsOf(r))}</span>
                  <StatusBadge status={r.status} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Link to="/app/passport" data-testid="dashboard-passport-cta" className="group flex items-center justify-between gap-4 rounded-2xl bg-[#1C1917] p-6 text-white shadow-lg transition-transform duration-200 hover:-translate-y-0.5">
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest text-amber-300">{tr("Work Evidence Passport")}</div>
          <div className="mt-1 font-heading text-xl font-semibold">{tr("Generate a source-linked PDF of your work record")}</div>
        </div>
        <ArrowRight className="size-6 transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    </div>
  );
}
