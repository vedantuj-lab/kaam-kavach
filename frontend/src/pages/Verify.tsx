import { tr } from "@/lib/i18n";
import { useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BadgeCheck, FileSearch, Loader2, ShieldAlert, ShieldX, XCircle } from "lucide-react";
import { ApiError, errorMessage, publicGet, publicUpload } from "@/lib/api";
import { fmtDate, inr } from "@/lib/format";
import type { FileCheck, PassportCheck } from "@/lib/types";
import { Brand } from "@/components/kk";
import { Button } from "@/components/ui/button";

// Public page reached from the QR code on a Work Evidence Passport. No login needed.
export default function Verify() {
  const { pid = "" } = useParams();
  const fileRef = useRef<HTMLInputElement>(null);
  const check = useQuery({
    queryKey: ["verify", pid],
    queryFn: () => publicGet<PassportCheck>(`/verify/${encodeURIComponent(pid)}`),
    retry: false,
  });
  const fileCheck = useMutation({
    mutationFn: (f: File) => publicUpload<FileCheck>(`/verify/${encodeURIComponent(pid)}/file`, f),
  });
  const notFound = check.error instanceof ApiError && check.error.status === 404;
  const s = check.data?.summary;

  return (
    <div className="min-h-dvh bg-[#FAF7F0]">
      <header className="border-b border-stone-200 bg-[#1C1917] px-5 py-4">
        <Link to="/" data-testid="verify-home-link"><Brand light /></Link>
      </header>
      <main className="mx-auto max-w-xl space-y-5 px-5 py-10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">{tr("Passport authenticity check")}</p>
          <h1 className="mt-1 font-heading text-3xl font-bold text-stone-900" data-testid="verify-title">{tr("Work Evidence Passport")}</h1>
          <p className="mt-1 font-mono text-sm text-stone-500" data-testid="verify-passport-id">{pid}</p>
        </div>

        {check.isLoading && (
          <div className="flex items-center gap-2 rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-600" data-testid="verify-loading">
            <Loader2 className="size-4 animate-spin" />{" "}{tr("Checking passport…")}</div>
        )}
        {check.isError && (
          <div className="flex gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800" data-testid="verify-not-found">
            <ShieldX className="size-5 shrink-0" />
            {notFound ? tr("No passport with this ID was issued by KaamKavach AI. The document may be altered or not genuine.") : errorMessage(check.error, tr("Could not check right now. Please try again."))}
          </div>
        )}
        {s && check.data && !check.isError && (
          <>
            <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm" data-testid="verify-result">
              <div className="flex items-center gap-2 font-semibold text-emerald-800">
                <BadgeCheck className="size-5" /> {tr("This Passport ID was issued by KaamKavach AI on")} {fmtDate(check.data.created_at)}
              </div>
              <p className="mt-2 text-xs text-stone-600" data-testid="verify-compare-note">{tr("Compare these figures with the document you received. To confirm the PDF itself has not been changed, check the file below.")}</p>
              {s.is_sample && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800" data-testid="verify-sample-flag">{tr("SAMPLE WORKSPACE — fictional demonstration data, not a real worker record.")}</p>
              )}
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                {([
                  ["Worker", s.worker],
                  ["Financial year", s.fy === "all" ? tr("All years") : s.fy],
                  ["Total earnings", inr(s.total_earnings)],
                  ["Worker-confirmed", inr(s.confirmed_earnings)],
                  ["Records", String(s.record_count)],
                  ["Platforms", String(s.platform_count)],
                  ["Open discrepancies", String(s.open_discrepancies)],
                  ["Language", s.language === "hi" ? "हिंदी" : s.language === "mr" ? "मराठी" : "English"],
                ] as const).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-stone-50 p-3">
                    <dt className="text-[11px] uppercase tracking-wider text-stone-500">{tr(k)}</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-stone-900" data-testid={`verify-${k.toLowerCase().replace(/ /g, "-")}`}>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-5" data-testid="verify-file-panel">
              <div className="font-semibold text-stone-900">{tr("Check the PDF file itself")}</div>
              <p className="mt-1 text-sm text-stone-600">{tr("Choose the PDF you received. We compare its fingerprint with the one recorded when it was issued — the file is not stored.")}</p>
              <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="hidden" data-testid="verify-file-input"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) fileCheck.mutate(f); e.target.value = ""; }} />
              <Button className="mt-3" onClick={() => fileRef.current?.click()} disabled={fileCheck.isPending} data-testid="verify-file-button">
                {fileCheck.isPending ? <Loader2 className="size-4 animate-spin" /> : <FileSearch className="size-4" />} Choose PDF to check
              </Button>
              {fileCheck.data && (
                fileCheck.data.match ? (
                  <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700" data-testid="verify-file-match"><BadgeCheck className="size-4" />{" "}{tr("This file matches exactly — it has not been altered.")}</p>
                ) : (
                  <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-red-700" data-testid="verify-file-mismatch"><XCircle className="size-4" />{" "}{tr("This file does not match the issued passport. It may have been changed.")}</p>
                )
              )}
              {fileCheck.isError && <p className="mt-3 text-sm text-red-700" data-testid="verify-file-error">{errorMessage(fileCheck.error, tr("Could not check the file"))}</p>}
            </div>
          </>
        )}

        <p className="flex gap-2 text-xs leading-relaxed text-stone-500" data-testid="verify-disclaimer">
          <ShieldAlert className="size-4 shrink-0" />
          {tr("The ID check confirms a Passport with this ID was generated by KaamKavach AI; the file check confirms a PDF is the unaltered original. The Passport is a personal record compiled from the worker's own documents — it is not an official government certificate and the figures are not officially verified.")}
        </p>
      </main>
    </div>
  );
}
