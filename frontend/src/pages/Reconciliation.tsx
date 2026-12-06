import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CopyCheck, CalendarX2, CheckCircle2, Calculator, FileText, RotateCcw, Loader2, ShieldAlert, UploadCloud, ReceiptIndianRupee } from "lucide-react";
import { apiGet, apiPut, apiUpload, errorMessage } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n, tr } from "@/lib/i18n";
import { inr } from "@/lib/format";
import type { Discrepancy, DocumentOut } from "@/lib/types";
import { EmptyState, PageHeader, Skeleton } from "@/components/kk";
import { invalidateWorkData } from "@/components/ReviewSheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<Discrepancy["status"], string> = {
  open: "Awaiting review",
  resolved: "Explained",
  corrected: "Corrected",
  dismissed: "Not an issue",
};

const TYPE_META = {
  earnings_difference: { icon: AlertTriangle, label: "Earnings difference", cls: "text-amber-600 bg-amber-50" },
  possible_duplicate: { icon: CopyCheck, label: "Possible duplicate", cls: "text-emerald-600 bg-emerald-50" },
  possible_missing_record: { icon: CalendarX2, label: "Possible missing record", cls: "text-emerald-700 bg-emerald-50" },
  unusual_deduction: { icon: ReceiptIndianRupee, label: "Unusual deductions", cls: "text-amber-700 bg-amber-50" },
} as const;

function Card({ d }: { d: Discrepancy }) {
  const { q, isSample } = useWs();
  const [note, setNote] = useState(d.resolution_note ?? "");
  const { t } = useI18n();
  const meta = TYPE_META[d.type];
  const fileRef = useRef<HTMLInputElement>(null);
  const up = useMutation({
    mutationFn: (file: File) => apiUpload<DocumentOut>(q("/documents"), file),
    onSuccess: (doc) => { toast.success(tr(`${doc.filename} uploaded — AI is reading it. Review it in My Records.`)); invalidateWorkData(); },
    onError: (e) => toast.error(errorMessage(e, tr("Upload failed"))),
  });
  const m = useMutation({
    mutationFn: (status: Discrepancy["status"]) => apiPut<Discrepancy>(q(`/discrepancies/${d.id}`), { status, note: note || null }),
    onSuccess: (r) => { toast.success(tr(r.status === "open" ? "Re-opened" : "Marked as reviewed")); invalidateWorkData(); },
    onError: (e) => toast.error(errorMessage(e, tr("Could not update"))),
  });
  return (
    <article data-testid={`discrepancy-card-${d.id}`} className={cn("rounded-2xl border bg-white p-5 shadow-sm", d.status === "open" ? "border-amber-200" : "border-stone-200 opacity-90")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", meta.cls)}><meta.icon className="size-5" aria-hidden="true" /></span>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">{tr(meta.label)}</div>
            <h3 className="font-heading text-lg font-semibold text-stone-900" data-testid={`discrepancy-title-${d.id}`}>{tr(d.title)}</h3>
            <div className="text-sm text-stone-500">{d.platform} · {d.period}</div>
          </div>
        </div>
        <div className="text-right">
          {d.amount > 0 && <div className="font-mono text-2xl font-bold text-stone-900" data-testid={`discrepancy-amount-${d.id}`}>{inr(d.amount)}</div>}
          <span data-testid={`discrepancy-status-${d.id}`} className={cn("mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold",
            d.status === "open" ? "bg-amber-100 text-amber-800" : d.status === "resolved" ? "bg-emerald-100 text-emerald-800"
              : d.status === "corrected" ? "bg-sky-100 text-sky-800" : "bg-stone-100 text-stone-600")}>
            {tr(STATUS_LABEL[d.status])}
          </span>
        </div>
      </div>
      <div className="mt-4 rounded-xl bg-stone-50 p-3 font-mono text-xs leading-relaxed text-stone-700" data-testid={`discrepancy-calculation-${d.id}`}>
        <div className="mb-1 flex items-center gap-1.5 font-sans font-semibold text-stone-800"><Calculator className="size-3.5" />{" "}{tr("Calculation")}</div>
        {tr(d.calculation)}
      </div>
      <p className="mt-3 text-sm text-stone-600">{tr(d.explanation)}</p>
      {d.sources.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {d.sources.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs text-stone-600"><FileText className="size-3" /> {s}</span>
          ))}
        </div>
      )}
      <div className="mt-4 space-y-2">
        <Textarea placeholder={tr("Add a note (e.g., incentive credited next cycle; platform clarified)")} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16 text-sm" data-testid={`discrepancy-note-${d.id}`} />
        <div className="flex flex-wrap gap-2">
          {d.type === "possible_missing_record" && d.status === "open" && !isSample && (
            <>
              <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.csv,application/pdf,image/jpeg,image/png,text/csv" className="hidden"
                data-testid={`discrepancy-upload-input-${d.id}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) up.mutate(f); e.target.value = ""; }} />
              <Button size="sm" onClick={() => fileRef.current?.click()} disabled={up.isPending} data-testid={`discrepancy-upload-${d.id}`}>
                {up.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <UploadCloud className="size-3.5" />} {t("uploadMissing")}
              </Button>
            </>
          )}
          {d.status === "open" ? (
            <>
              <Button size="sm" onClick={() => m.mutate("resolved")} disabled={m.isPending} className="bg-[#059669] hover:bg-[#065F46]" data-testid={`discrepancy-resolve-${d.id}`}>
                {m.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />} {t("markResolved")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => m.mutate("corrected")} disabled={m.isPending} data-testid={`discrepancy-corrected-${d.id}`}>{tr("Mark corrected")}</Button>
              <Button size="sm" variant="outline" onClick={() => m.mutate("dismissed")} disabled={m.isPending} data-testid={`discrepancy-dismiss-${d.id}`}>{t("notAnIssue")}</Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={() => m.mutate("open")} disabled={m.isPending} data-testid={`discrepancy-reopen-${d.id}`}><RotateCcw className="size-3.5" /> {t("reopen")}</Button>
          )}
        </div>
      </div>
    </article>
  );
}

export default function Reconciliation() {
  const { ws, q } = useWs();
  const { t } = useI18n();
  const [tab, setTab] = useState("open");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["discrepancies", ws],
    queryFn: () => apiGet<Discrepancy[]>(q("/discrepancies")),
  });
  const list = (data ?? []).filter((d) => (tab === "open" ? d.status === "open" : tab === "reviewed" ? d.status !== "open" : true));
  const openTotal = (data ?? []).filter((d) => d.status === "open" && d.type === "earnings_difference").reduce((a, d) => a + d.amount, 0);
  return (
    <div className="space-y-6">
      <PageHeader title={t("reconciliation")} subtitle={t("reconSub")} />
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-stone-700" data-testid="reconciliation-neutral-note">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden="true" />
        <p>{tr("These are possible discrepancies found by comparing figures in your own documents. They may have simple explanations (timing, adjustments, extraction errors). KaamKavach never concludes that a platform acted wrongly.")}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(["earnings_difference", "possible_duplicate", "possible_missing_record", "unusual_deduction"] as const).map((k) => {
          const M = TYPE_META[k];
          const n = (data ?? []).filter((d) => d.type === k && d.status === "open").length;
          return (
            <div key={k} className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm" data-testid={`recon-summary-${k}`}>
              <span className={cn("grid size-10 place-items-center rounded-xl", M.cls)}><M.icon className="size-5" /></span>
              <div><div className="font-mono text-xl font-bold">{n}</div><div className="text-xs text-stone-500">{tr(`${M.label} (open)`)}</div></div>
            </div>
          );
        })}
      </div>
      {openTotal > 0 && <p className="text-sm text-stone-600" data-testid="recon-open-total">{tr("Open earnings differences total")}{" "}<b className="font-mono">{inr(openTotal)}</b>.</p>}
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList data-testid="recon-tabs">
          <TabsTrigger value="open" data-testid="recon-tab-open">{t("openTab")}</TabsTrigger>
          <TabsTrigger value="reviewed" data-testid="recon-tab-reviewed">{t("reviewedTab")}</TabsTrigger>
          <TabsTrigger value="all" data-testid="recon-tab-all">{t("allTab")}</TabsTrigger>
        </TabsList>
      </Tabs>
      {isError && <p className="text-sm text-red-600" data-testid="recon-error">{t("loadError")}</p>}
      {isLoading ? <Skeleton className="h-48" /> : list.length === 0 ? (
        <EmptyState testId="recon-empty" title={tab === "open" ? "Nothing to review" : "No items"} body="When your records show a possible difference, duplicate or missing month, it will appear here." />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{list.map((d) => <Card key={d.id + d.status} d={d} />)}</div>
      )}
    </div>
  );
}
