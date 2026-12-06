import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Loader2, CheckCheck, ExternalLink, Quote } from "lucide-react";
import { apiBlob, apiGet, apiPost, errorMessage } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n, tr } from "@/lib/i18n";
import { queryClient } from "@/lib/queryClient";
import { earningsOf, inr, pct } from "@/lib/format";
import type { DocumentDetail, FieldConfidence, RecordUpdateWithId, WorkRecord } from "@/lib/types";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfidencePill, StatusBadge } from "@/components/kk";

type Editable = Pick<WorkRecord, "id" | "platform" | "period_start" | "period_end" | "gross_earnings" | "incentives" | "deductions" | "net_payout" | "active_days" | "tasks_completed">;

const NUM_FIELDS: { key: keyof Editable & keyof FieldConfidence | "active_days" | "tasks_completed"; label: string }[] = [
  { key: "gross_earnings", label: "Gross earnings (₹)" },
  { key: "incentives", label: "Incentives (₹)" },
  { key: "deductions", label: "Deductions (₹)" },
  { key: "net_payout", label: "Net payout (₹)" },
  { key: "active_days", label: "Active days" },
  { key: "tasks_completed", label: "Tasks / trips" },
];

export function invalidateWorkData() {
  for (const k of ["documents", "document", "records", "dashboard", "discrepancies", "analytics", "insights", "notifications"]) {
    queryClient.invalidateQueries({ queryKey: [k] });
  }
}

export default function ReviewSheet({ docId, onClose }: { docId: string | null; onClose: () => void }) {
  const { ws, q } = useWs();
  const { t } = useI18n();
  const { data, isLoading } = useQuery({
    queryKey: ["document", ws, docId],
    queryFn: () => apiGet<DocumentDetail>(q(`/documents/${docId}`)),
    enabled: !!docId,
  });
  const [rows, setRows] = useState<Editable[]>([]);
  useEffect(() => {
    if (data) setRows(data.records.map((r) => ({ ...r })));
  }, [data]);

  const confirm = useMutation({
    mutationFn: () => {
      const original = new Map((data?.records ?? []).map((r) => [r.id, r]));
      const changes: RecordUpdateWithId[] = rows
        .map((r) => {
          const o = original.get(r.id);
          if (!o) return null;
          const diff: RecordUpdateWithId = { id: r.id };
          let changed = false;
          (Object.keys(r) as (keyof Editable)[]).forEach((k) => {
            if (k !== "id" && r[k] !== o[k]) {
              (diff as unknown as Record<string, unknown>)[k] = r[k];
              changed = true;
            }
          });
          return changed ? diff : null;
        })
        .filter((x): x is RecordUpdateWithId => x !== null);
      return apiPost<DocumentDetail>(q(`/documents/${docId}/confirm`), { records: changes });
    },
    onSuccess: () => {
      toast.success(tr("Records confirmed and added to your Work Ledger"));
      invalidateWorkData();
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e, tr("Could not confirm records"))),
  });

  const openSource = async () => {
    if (!data?.has_file) return;
    try {
      const blob = await apiBlob(q(`/documents/${data.id}/file`));
      window.open(URL.createObjectURL(blob), "_blank");
    } catch (e) {
      toast.error(errorMessage(e, tr("Could not open the source file")));
    }
  };

  const set = (i: number, k: keyof Editable, v: string) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: k === "platform" || k.startsWith("period") ? v : Number(v) || 0 } : r)));

  const pending = data?.records.some((r) => r.status === "ai_extracted");

  return (
    <Sheet open={!!docId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-2xl" data-testid="review-sheet">
        <SheetHeader>
          <SheetTitle className="font-heading text-xl">{t("review")}</SheetTitle>
          <SheetDescription>{tr("Check every value against your document. Correct anything the AI got wrong, then confirm. Confidence shows how sure the AI is about each field.")}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-8">
          {isLoading || !data ? (
            <div className="flex items-center gap-2 py-10 text-sm text-stone-500"><Loader2 className="size-4 animate-spin" />{" "}{tr("Loading extraction…")}</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-stone-50 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="size-5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold" data-testid="review-filename">{data.filename}</div>
                    <div className="text-xs text-stone-500">
                      {data.platform_detected ?? tr("Unknown platform")} · {tr(`${data.pages ?? "?"} page(s)`)} · {tr("overall confidence")}{" "}
                      <span data-testid="review-overall-confidence" className="font-mono font-semibold">{pct(data.overall_confidence)}</span>
                    </div>
                  </div>
                </div>
                {data.has_file && (
                  <Button variant="outline" size="sm" onClick={openSource} data-testid="review-open-source">
                    <ExternalLink className="size-3.5" />{" "}{tr("Open source")}</Button>
                )}
              </div>
              {data.extraction_notes && <p className="text-xs italic text-stone-500">{tr("AI note:")} {data.extraction_notes}</p>}
              {rows.length === 0 && <p className="text-sm text-stone-500" data-testid="review-no-records">{tr("No earnings records were found in this document.")}</p>}
              {rows.map((r, i) => {
                const src = data.records[i];
                return (
                  <div key={r.id} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm" data-testid={`review-record-${i}`}>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                        {src.source_row != null
                          ? tr(`Record ${i + 1} · source row ${src.source_row}`)
                          : tr(`Record ${i + 1} · source page ${src.source_page ?? 1}`)}
                      </div>
                      <StatusBadge status={src.status} testId={`review-record-${i}-status`} />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label className="flex items-center justify-between text-xs">{tr("Platform")}{" "}<ConfidencePill value={src.confidence.platform} /></Label>
                        <Input data-testid={`review-record-${i}-platform`} value={r.platform} onChange={(e) => set(i, "platform", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="flex items-center justify-between text-xs">{tr("Period start")}{" "}<ConfidencePill value={src.confidence.period} /></Label>
                        <Input type="date" data-testid={`review-record-${i}-period-start`} value={r.period_start} onChange={(e) => set(i, "period_start", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">{tr("Period end")}</Label>
                        <Input type="date" data-testid={`review-record-${i}-period-end`} value={r.period_end} onChange={(e) => set(i, "period_end", e.target.value)} />
                      </div>
                      {NUM_FIELDS.map((f) => (
                        <div className="space-y-1" key={f.key}>
                          <Label className="flex items-center justify-between text-xs">
                            {tr(f.label)}
                            {f.key in src.confidence && <ConfidencePill value={src.confidence[f.key as keyof FieldConfidence]} testId={`review-record-${i}-${f.key}-confidence`} />}
                          </Label>
                          <Input
                            type="number"
                            inputMode="decimal"
                            className="font-mono"
                            data-testid={`review-record-${i}-${f.key}`}
                            value={String(r[f.key as keyof Editable])}
                            onChange={(e) => set(i, f.key as keyof Editable, e.target.value)}
                          />
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs">
                      <span className="text-stone-600">{tr("Calculated earnings:")}{" "}<b className="font-mono">{inr(earningsOf(r))}</b>
                      </span>
                      {Math.abs(earningsOf(r) - r.net_payout) >= 1 && (
                        <span className="font-semibold text-amber-700" data-testid={`review-record-${i}-difference`}>
                          {tr("Possible difference vs payout:")} {inr(Math.abs(earningsOf(r) - r.net_payout))}
                        </span>
                      )}
                    </div>
                    {src.source_excerpt && (
                      <p className="mt-2 flex gap-1.5 text-xs text-stone-500"><Quote className="size-3 shrink-0" aria-hidden="true" /> {src.source_excerpt}</p>
                    )}
                  </div>
                );
              })}
              {rows.length > 0 && (
                <div className="sticky bottom-0 flex flex-col gap-2 border-t bg-white/95 pt-3 backdrop-blur sm:flex-row sm:justify-end">
                  <Button variant="outline" onClick={onClose} data-testid="review-cancel">{tr("Cancel")}</Button>
                  <Button onClick={() => confirm.mutate()} disabled={confirm.isPending} data-testid="review-confirm-all" className="bg-[#059669] hover:bg-[#065F46]">
                    {confirm.isPending ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}
                    {pending ? t("confirmAll") : tr("Save corrections")}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
