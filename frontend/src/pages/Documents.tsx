import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { UploadCloud, FileText, Image as ImageIcon, Sheet as SheetIcon, Trash2, RefreshCw, Eye, Loader2, ScanLine } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiUpload, errorMessage } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n } from "@/lib/i18n";
import { fmtDate, pct } from "@/lib/format";
import type { DocumentOut } from "@/lib/types";
import { DocStatusBadge, EmptyState, PageHeader, Skeleton } from "@/components/kk";
import ReviewSheet, { invalidateWorkData } from "@/components/ReviewSheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.csv,application/pdf,image/jpeg,image/png,text/csv";

function iconFor(mime: string) {
  if (mime.startsWith("image/")) return <ImageIcon className="size-5" aria-hidden="true" />;
  if (mime === "text/csv") return <SheetIcon className="size-5" aria-hidden="true" />;
  return <FileText className="size-5" aria-hidden="true" />;
}

export default function Documents() {
  const { ws, q, isSample } = useWs();
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [deleteDoc, setDeleteDoc] = useState<DocumentOut | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["documents", ws],
    queryFn: () => apiGet<DocumentOut[]>(q("/documents")),
    refetchInterval: (query) => ((query.state.data ?? []).some((d) => d.status === "processing") ? 3000 : false),
  });
  // When a document finishes extracting, refresh ledger/dashboard/notifications.
  const processingKey = (data ?? []).filter((d) => d.status === "processing").map((d) => d.id).join(",");
  const prevKey = useRef("");
  useEffect(() => {
    if (prevKey.current && prevKey.current !== processingKey) invalidateWorkData();
    prevKey.current = processingKey;
  }, [processingKey]);

  const upload = useMutation({
    mutationFn: (file: File) => apiUpload<DocumentOut>(q("/documents"), file),
    onSuccess: (d) => {
      toast.success(`Uploaded ${d.filename}. AI extraction started…`);
      invalidateWorkData();
    },
    onError: (e) => toast.error(errorMessage(e, "Upload failed")),
  });
  const retry = useMutation({
    mutationFn: (id: string) => apiPost<DocumentOut>(q(`/documents/${id}/retry`)),
    onSuccess: () => { toast.success("Re-running extraction"); invalidateWorkData(); },
    onError: (e) => toast.error(errorMessage(e, "Retry failed")),
  });
  const del = useMutation({
    mutationFn: (id: string) => apiDelete<{ records_removed: number }>(q(`/documents/${id}`)),
    onSuccess: (r) => { toast.success(`Document deleted (${r.records_removed} linked record(s) removed)`); setDeleteDoc(null); invalidateWorkData(); },
    onError: (e) => toast.error(errorMessage(e, "Delete failed")),
  });

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((f) => {
      if (f.size > 10 * 1024 * 1024) return toast.error(`${f.name} is larger than 10 MB`);
      upload.mutate(f);
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("documents")} subtitle="Smart Document Intelligence — upload statements, payout screenshots or CSV exports. AI extracts the values; you review and confirm." />

      {isSample ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-800" data-testid="sample-upload-disabled">
          Uploads are turned off in the Sample Workspace so demo data never mixes with yours. Switch to <b>My Records</b> in the top bar to upload your own documents.
        </div>
      ) : (
        <div
          data-testid="upload-dropzone"
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}
          className={cn(
            "relative overflow-hidden rounded-3xl border-2 border-dashed bg-white p-8 text-center transition-colors duration-200 sm:p-12",
            drag ? "border-blue-500 bg-blue-50" : "border-slate-300 hover:border-blue-400",
          )}
        >
          {upload.isPending && <div className="absolute inset-x-0 h-0.5 animate-scan bg-gradient-to-r from-transparent via-blue-500 to-transparent" />}
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#0D9488] text-white shadow-lg shadow-blue-500/25">
            {upload.isPending ? <Loader2 className="size-6 animate-spin" /> : <UploadCloud className="size-6" aria-hidden="true" />}
          </div>
          <h2 className="mt-4 font-heading text-xl font-semibold text-slate-900">Drop your documents here</h2>
          <p className="mt-1 text-sm text-slate-500">PDF, JPG, PNG or CSV · up to 10 MB each · take a clear photo of paper statements</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={() => inputRef.current?.click()} disabled={upload.isPending} data-testid="upload-browse-button" className="rounded-full">
              <UploadCloud className="size-4" /> Choose files
            </Button>
            <label className={cn("inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:hidden")} data-testid="upload-scan-button">
              <ScanLine className="size-4" /> Scan with camera
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
            </label>
          </div>
          <input ref={inputRef} type="file" multiple accept={ACCEPT} className="hidden" data-testid="upload-file-input" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
        </div>
      )}

      {isError && <p className="text-sm text-red-600" data-testid="documents-error">Couldn't load documents.</p>}
      {isLoading && <Skeleton className="h-40" />}
      {data && data.length === 0 && <EmptyState testId="documents-empty" title="No documents yet" body="Your uploaded documents and their AI extraction status will appear here." />}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.map((d) => (
          <div key={d.id} data-testid={`document-card-${d.id}`} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow duration-200 hover:shadow-md">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">{iconFor(d.mime_type)}</span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900" data-testid={`document-name-${d.id}`}>{d.filename}</div>
                  <div className="text-xs text-slate-500">{fmtDate(d.uploaded_at)} · {d.is_sample ? "sample" : `${(d.size_bytes / 1024).toFixed(0)} KB`}</div>
                </div>
              </div>
              <DocStatusBadge status={d.status} testId={`document-status-${d.id}`} />
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
              <div><dt className="text-[10px] uppercase tracking-wider text-slate-500">Platform</dt><dd className="truncate text-xs font-semibold">{d.platform_detected ?? "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-wider text-slate-500">Records</dt><dd className="font-mono text-xs font-semibold" data-testid={`document-record-count-${d.id}`}>{d.record_count}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-wider text-slate-500">Confidence</dt><dd className="font-mono text-xs font-semibold">{d.overall_confidence != null ? pct(d.overall_confidence) : "—"}</dd></div>
            </dl>
            {d.status === "processing" && <p className="mt-3 flex items-center gap-2 text-xs text-sky-700"><Loader2 className="size-3.5 animate-spin" /> Gemini is reading your document…</p>}
            {d.error && <p className="mt-3 text-xs text-red-600">{d.error}</p>}
            <div className="mt-4 flex flex-wrap gap-2 pt-1">
              {(d.status === "extracted" || d.status === "confirmed") && (
                <Button size="sm" variant={d.status === "extracted" ? "default" : "outline"} onClick={() => setReviewId(d.id)} data-testid={`document-review-${d.id}`} className={d.status === "extracted" ? "bg-[#0D9488] hover:bg-[#0F766E]" : ""}>
                  <Eye className="size-3.5" /> {d.status === "extracted" ? t("review") : "View records"}
                </Button>
              )}
              {d.status === "failed" && d.has_file && (
                <Button size="sm" variant="outline" onClick={() => retry.mutate(d.id)} data-testid={`document-retry-${d.id}`}><RefreshCw className="size-3.5" /> Retry</Button>
              )}
              <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setDeleteDoc(d)} data-testid={`document-delete-${d.id}`}>
                <Trash2 className="size-3.5" /> Delete
              </Button>
            </div>
          </div>
        ))}
      </div>

      <ReviewSheet docId={reviewId} onClose={() => setReviewId(null)} />

      <Dialog open={!!deleteDoc} onOpenChange={(o) => !o && setDeleteDoc(null)}>
        <DialogContent data-testid="delete-document-dialog">
          <DialogHeader>
            <DialogTitle>Delete this document?</DialogTitle>
            <DialogDescription>
              “{deleteDoc?.filename}” and all {deleteDoc?.record_count ?? 0} record(s) extracted from it will be permanently removed from your ledger.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDoc(null)} data-testid="delete-document-cancel">Cancel</Button>
            <Button variant="destructive" disabled={del.isPending} onClick={() => deleteDoc && del.mutate(deleteDoc.id)} data-testid="delete-document-confirm">
              {del.isPending && <Loader2 className="size-4 animate-spin" />} Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
