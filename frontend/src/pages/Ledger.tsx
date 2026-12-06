import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, CheckCircle2, Plus, Loader2, FileText, Trash2, Info, ExternalLink } from "lucide-react";
import { apiBlob, apiDelete, apiGet, apiPost, errorMessage } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n, tr } from "@/lib/i18n";
import { earningsOf, fmtDate, inr, pct } from "@/lib/format";
import type { Discrepancy, WorkRecord } from "@/lib/types";
import { EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/kk";
import ReviewSheet, { invalidateWorkData } from "@/components/ReviewSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const STATUS_LABEL: Record<string, string> = { all: "All statuses", ai_extracted: "AI Extracted", worker_confirmed: "Worker Confirmed", officially_verified: "Officially Verified" };

function AddRecordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { q } = useWs();
  const { t } = useI18n();
  const [f, setF] = useState({ platform: "", period_start: "", period_end: "", gross_earnings: "", incentives: "", deductions: "", net_payout: "", active_days: "" });
  const m = useMutation({
    mutationFn: () =>
      apiPost<WorkRecord>(q("/records"), {
        platform: f.platform, period_start: f.period_start, period_end: f.period_end || f.period_start,
        gross_earnings: Number(f.gross_earnings) || 0, incentives: Number(f.incentives) || 0, deductions: Number(f.deductions) || 0,
        net_payout: Number(f.net_payout) || 0, active_days: Number(f.active_days) || 0, notes: "Manually entered by worker",
      }),
    onSuccess: () => { toast.success(tr("Record added")); invalidateWorkData(); onClose(); },
    onError: (e) => toast.error(errorMessage(e, tr("Could not add record"))),
  });
  const field = (k: keyof typeof f, label: string, type = "number") => (
    <div className="space-y-1">
      <Label className="text-xs">{tr(label)}</Label>
      <Input type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`add-record-${k}`} />
    </div>
  );
  const valid = f.platform.trim() && f.period_start;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" data-testid="add-record-dialog">
        <DialogHeader>
          <DialogTitle>{tr("Add a record manually")}</DialogTitle>
          <DialogDescription>{tr("For earnings without a document. It will be marked Worker Confirmed with source “Manually entered”.")}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">{field("platform", "Platform", "text")}</div>
          {field("period_start", "Period start", "date")}
          {field("period_end", "Period end", "date")}
          {field("gross_earnings", "Gross (₹)")}
          {field("incentives", "Incentives (₹)")}
          {field("deductions", "Deductions (₹)")}
          {field("net_payout", "Net payout (₹)")}
          {field("active_days", "Active days")}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tr("Cancel")}</Button>
          <Button disabled={!valid || m.isPending} onClick={() => m.mutate()} data-testid="add-record-submit">
            {m.isPending && <Loader2 className="size-4 animate-spin" />} {t("addRecord")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Ledger() {
  const { ws, q } = useWs();
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const status = params.get("status") ?? "all";
  const [platform, setPlatform] = useState("all");
  const [selected, setSelected] = useState<WorkRecord | null>(null);
  const [reviewDoc, setReviewDoc] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["records", ws],
    queryFn: () => apiGet<WorkRecord[]>(q("/records")),
  });
  const platforms = useMemo(() => [...new Set((data ?? []).map((r) => r.platform))].sort(), [data]);
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (data ?? []).filter(
      (r) =>
        (status === "all" || r.status === status) &&
        (platform === "all" || r.platform === platform) &&
        (!s || [r.platform, r.source_filename ?? "", r.period_start, r.notes ?? ""].some((x) => x.toLowerCase().includes(s))),
    );
  }, [data, search, status, platform]);
  const { data: discs } = useQuery({ queryKey: ["discrepancies", ws], queryFn: () => apiGet<Discrepancy[]>(q("/discrepancies")) });
  // Same rule as analytics: extra copies of a possible duplicate count once unless marked "Not an issue".
  const dupExtras = useMemo(() => new Set((discs ?? []).filter((d) => d.type === "possible_duplicate" && d.status !== "dismissed").flatMap((d) => d.record_ids.slice(1))), [discs]);
  const total = rows.reduce((a, r) => a + (dupExtras.has(r.id) ? 0 : earningsOf(r)), 0);
  const dupHidden = rows.filter((r) => dupExtras.has(r.id)).length;

  const openSource = async (docId: string) => {
    try {
      const blob = await apiBlob(q(`/documents/${docId}/file`));
      window.open(URL.createObjectURL(blob), "_blank");
    } catch (e) {
      toast.error(errorMessage(e, tr("The source file is not available")));
    }
  };

  const confirm = useMutation({
    mutationFn: (id: string) => apiPost<WorkRecord>(q(`/records/${id}/confirm`)),
    onSuccess: (r) => { toast.success(tr("Record confirmed")); setSelected(r); invalidateWorkData(); },
    onError: (e) => toast.error(errorMessage(e, tr("Could not confirm"))),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete(q(`/records/${id}`)),
    onSuccess: () => { toast.success(tr("Record deleted")); setSelected(null); invalidateWorkData(); },
    onError: (e) => toast.error(errorMessage(e, tr("Could not delete"))),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("ledger")}
        subtitle={t("ledgerSub")}
        actions={<Button onClick={() => setAdding(true)} data-testid="ledger-add-record" variant="outline" className="rounded-full"><Plus className="size-4" /> {t("addRecord")}</Button>}
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
          <Input placeholder={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" data-testid="ledger-search-input" />
        </div>
        <Select value={platform} onValueChange={(v: string) => setPlatform(v)}>
          <SelectTrigger className="w-full lg:w-52" data-testid="ledger-platform-filter">
            <SelectValue>{(v) => (v === "all" ? t("allPlatforms") : (v as string))}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("allPlatforms")}</SelectItem>
            {platforms.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v: string) => setParams(v === "all" ? {} : { status: v })}>
          <SelectTrigger className="w-full lg:w-52" data-testid="ledger-status-filter">
            <SelectValue>{(v) => tr(STATUS_LABEL[v as string] ?? String(v))}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{tr(v)}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-stone-600">
        <span data-testid="ledger-count"><b className="font-mono text-stone-900">{rows.length}</b>{" "}{tr("record(s)")}</span>
        <span data-testid="ledger-total">{tr("Earnings shown:")}{" "}<b className="font-mono text-stone-900">{inr(total)}</b>{dupHidden > 0 && <span data-testid="ledger-duplicates-note" className="ml-2 text-xs text-amber-700">{tr("Possible duplicates are counted once in this total.")}</span>}</span>
        <span className="flex items-center gap-1.5 text-xs text-stone-500"><Info className="size-3.5" /> “Officially Verified” is only shown when authorised evidence exists.</span>
      </div>

      {isError && <p className="text-sm text-red-600" data-testid="ledger-error">{t("loadError")}</p>}
      {isLoading ? <Skeleton className="h-64" /> : rows.length === 0 ? (
        <EmptyState testId="ledger-empty" title={tr("No matching records")} body="Upload documents or change your filters to see records here." />
      ) : (
        <>
        <ul className="space-y-3 md:hidden" data-testid="ledger-mobile-list">
          {rows.map((r) => (
            <li key={r.id}>
              <button onClick={() => setSelected(r)} data-testid={`ledger-card-${r.id}`} className="w-full rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm transition-shadow active:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-stone-900">{r.platform}</div>
                    <div className="text-xs text-stone-500">{fmtDate(r.period_start)} – {fmtDate(r.period_end)}</div>
                  </div>
                  <span className="font-mono font-bold text-stone-900">{inr(earningsOf(r))}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] text-stone-500">{r.source_filename ?? tr("Manual entry")}{r.source_page ? ` · p.${r.source_page}` : ""}</span>
                  <StatusBadge status={r.status} />
                </div>
              </button>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm md:block">
          <Table data-testid="ledger-table">
            <TableHeader>
              <TableRow className="bg-stone-50">
                <TableHead>{tr("Platform")}</TableHead>
                <TableHead>{tr("Reporting period")}</TableHead>
                <TableHead className="text-right">{tr("Earnings")}</TableHead>
                <TableHead className="hidden text-right md:table-cell">{tr("Net payout")}</TableHead>
                <TableHead className="hidden lg:table-cell">{tr("Source")}</TableHead>
                <TableHead>{tr("Status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id} className="cursor-pointer transition-colors hover:bg-emerald-50/40" onClick={() => setSelected(r)} data-testid={`ledger-row-${r.id}`}>
                  <TableCell className="font-semibold text-stone-900">{r.platform}</TableCell>
                  <TableCell className="text-stone-600">{fmtDate(r.period_start)} – {fmtDate(r.period_end)}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">{inr(earningsOf(r))}</TableCell>
                  <TableCell className="hidden text-right font-mono md:table-cell">{inr(r.net_payout)}</TableCell>
                  <TableCell className="hidden max-w-48 truncate text-xs text-stone-500 lg:table-cell">{r.source_filename ?? tr("Manual entry")}{r.source_page ? ` · p.${r.source_page}` : ""}{r.source_row ? ` · row ${r.source_row}` : ""}</TableCell>
                  <TableCell><StatusBadge status={r.status} testId={`ledger-row-status-${r.id}`} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        </>
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md" data-testid="record-detail-sheet">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="font-heading text-xl">{selected.platform}</SheetTitle>
                <SheetDescription>{fmtDate(selected.period_start)} – {fmtDate(selected.period_end)}</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-8">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={selected.status} testId="record-detail-status" />
                  {selected.worker_edited && <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">{tr("Edited by worker")}</span>}
                  {selected.is_sample && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">SAMPLE</span>}
                </div>
                <dl className="divide-y rounded-xl border">
                  {([
                    ["Gross earnings", inr(selected.gross_earnings), selected.confidence.gross_earnings],
                    ["Incentives", inr(selected.incentives), selected.confidence.incentives],
                    ["Deductions", `− ${inr(selected.deductions)}`, selected.confidence.deductions],
                    ["Earnings (calculated)", inr(earningsOf(selected)), null],
                    ["Net payout (stated)", inr(selected.net_payout), selected.confidence.net_payout],
                    ["Active days", String(selected.active_days), null],
                    ["Tasks / trips", String(selected.tasks_completed), null],
                  ] as [string, string, number | null][]).map(([k, v, c]) => (
                    <div key={k} className="flex items-center justify-between px-3 py-2 text-sm">
                      <dt className="text-stone-500">{tr(k)}</dt>
                      <dd className="flex items-center gap-2 font-mono font-semibold">{v}{c != null && selected.document_id && <span className="text-[10px] text-stone-400">AI {pct(c)}</span>}</dd>
                    </div>
                  ))}
                </dl>
                <div className="rounded-xl bg-stone-50 p-3 text-xs text-stone-600" data-testid="record-detail-source">
                  <div className="mb-1 flex items-center gap-1.5 font-semibold text-stone-800"><FileText className="size-3.5" />{" "}{tr("Source reference")}</div>
                  {selected.source_filename ? `${selected.source_filename}${selected.source_page ? `, page ${selected.source_page}` : ""}` : tr("Manually entered by worker")}
                  {selected.source_excerpt && <p className="mt-1 italic">“{selected.source_excerpt}”</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.status === "ai_extracted" && (
                    <Button onClick={() => confirm.mutate(selected.id)} disabled={confirm.isPending} className="bg-[#059669] hover:bg-[#065F46]" data-testid="record-detail-confirm">
                      {confirm.isPending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} Confirm as correct
                    </Button>
                  )}
                  {selected.document_id && (
                    <Button variant="outline" onClick={() => { setReviewDoc(selected.document_id); setSelected(null); }} data-testid="record-detail-edit">{tr("Review / edit in document")}</Button>
                  )}
                  {selected.document_id && !selected.is_sample && (
                    <Button variant="outline" onClick={() => openSource(selected.document_id!)} data-testid="record-detail-open-source"><ExternalLink className="size-4" />{" "}{tr("Open source file")}</Button>
                  )}
                  <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => del.mutate(selected.id)} data-testid="record-detail-delete"><Trash2 className="size-4" />{" "}{tr("Delete")}</Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <ReviewSheet docId={reviewDoc} onClose={() => setReviewDoc(null)} />
      <AddRecordDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
