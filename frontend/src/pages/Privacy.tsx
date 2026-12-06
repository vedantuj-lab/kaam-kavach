import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Trash2, Loader2, ShieldCheck, Lock, RotateCcw, Database, FileText } from "lucide-react";
import { apiDelete, apiGet, apiPost, downloadFile, errorMessage } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n } from "@/lib/i18n";
import { fmtDate } from "@/lib/format";
import type { DocumentOut, PrivacySummary } from "@/lib/types";
import { PageHeader, Panel } from "@/components/kk";
import { invalidateWorkData } from "@/components/ReviewSheet";
import { queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Privacy() {
  const { ws, q, isSample } = useWs();
  const { t } = useI18n();
  const [confirmText, setConfirmText] = useState("");
  const [open, setOpen] = useState(false);
  const summary = useQuery({ queryKey: ["privacy", ws], queryFn: () => apiGet<PrivacySummary>(q("/privacy/summary")) });
  const docs = useQuery({ queryKey: ["documents", ws], queryFn: () => apiGet<DocumentOut[]>(q("/documents")) });

  const refresh = () => { invalidateWorkData(); queryClient.invalidateQueries({ queryKey: ["privacy"] }); queryClient.invalidateQueries({ queryKey: ["chat"] }); };
  const exp = useMutation({
    mutationFn: () => downloadFile(q("/privacy/export"), `kaamkavach_export_${ws}.json`),
    onSuccess: () => toast.success("Your data export has downloaded"),
    onError: (e) => toast.error(errorMessage(e, "Export failed")),
  });
  const delDoc = useMutation({
    mutationFn: (id: string) => apiDelete(q(`/documents/${id}`)),
    onSuccess: () => { toast.success("Document and its records deleted"); refresh(); },
    onError: (e) => toast.error(errorMessage(e, "Delete failed")),
  });
  const wipe = useMutation({
    mutationFn: () => apiDelete(q("/privacy/all")),
    onSuccess: () => { toast.success("All data in this workspace was deleted"); setOpen(false); setConfirmText(""); refresh(); },
    onError: (e) => toast.error(errorMessage(e, "Delete failed")),
  });
  const reset = useMutation({
    mutationFn: () => apiPost("/sample/reset"),
    onSuccess: () => { toast.success("Sample workspace restored"); refresh(); },
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("privacy")} subtitle="Privacy & Data Control Centre — see what is stored, export it, or delete it. You stay in control." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          [ShieldCheck, "Private by default", "Only your signed-in account can read your documents and records."],
          [Lock, "Secure storage", "Files are stored in the app's database and served only to you — never public links."],
          [Database, "No hidden sharing", "Data is used only to build your record and answer your questions."],
        ].map(([Icon, h, b]) => {
          const I = Icon as typeof ShieldCheck;
          return (
            <div key={h as string} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <I className="size-5 text-teal-600" />
              <h3 className="mt-2 font-heading font-semibold">{h as string}</h3>
              <p className="mt-1 text-sm text-slate-500">{b as string}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title={`Stored in ${isSample ? "Sample Workspace" : "My Records"}`} testId="privacy-summary">
          <dl className="grid grid-cols-2 gap-3">
            {summary.data && Object.entries(summary.data).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-3">
                <dt className="text-xs capitalize text-slate-500">{k.replace(/_/g, " ")}</dt>
                <dd className="font-mono text-xl font-bold" data-testid={`privacy-count-${k}`}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => exp.mutate()} disabled={exp.isPending} data-testid="privacy-export-button" className="rounded-full">
              {exp.isPending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} {t("exportData")} (JSON)
            </Button>
            {isSample ? (
              <Button variant="outline" onClick={() => reset.mutate()} disabled={reset.isPending} data-testid="privacy-reset-sample" className="rounded-full">
                <RotateCcw className="size-4" /> Reset sample data
              </Button>
            ) : null}
            <Button variant="destructive" onClick={() => setOpen(true)} data-testid="privacy-delete-all-button" className="rounded-full">
              <Trash2 className="size-4" /> {t("deleteAll")}
            </Button>
          </div>
        </Panel>

        <Panel title="Your documents" testId="privacy-documents">
          {(docs.data ?? []).length === 0 && <p className="py-4 text-sm text-slate-500">No documents stored.</p>}
          <ul className="divide-y">
            {docs.data?.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5" data-testid={`privacy-doc-${d.id}`}>
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="size-4 shrink-0 text-blue-600" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{d.filename}</div>
                    <div className="text-xs text-slate-500">{fmtDate(d.uploaded_at)} · {d.record_count} record(s)</div>
                  </div>
                </div>
                <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => delDoc.mutate(d.id)} disabled={delDoc.isPending} data-testid={`privacy-doc-delete-${d.id}`}>
                  <Trash2 className="size-3.5" /> Delete
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="privacy-delete-all-dialog">
          <DialogHeader>
            <DialogTitle>Delete all data in {isSample ? "the Sample Workspace" : "My Records"}?</DialogTitle>
            <DialogDescription>Documents, stored files, ledger records, discrepancy reviews, notifications and assistant chats will be permanently erased. Type DELETE to confirm.</DialogDescription>
          </DialogHeader>
          <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="DELETE" data-testid="privacy-delete-all-input" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={confirmText !== "DELETE" || wipe.isPending} onClick={() => wipe.mutate()} data-testid="privacy-delete-all-confirm">
              {wipe.isPending && <Loader2 className="size-4 animate-spin" />} Delete everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
