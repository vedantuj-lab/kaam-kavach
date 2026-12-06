import { ShieldCheck, Sparkles, BadgeCheck, Loader2, AlertTriangle, CheckCircle2, FileText } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import type { DocStatus, RecordStatus } from "@/lib/types";
import { useI18n, tr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function Brand({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)} data-testid="brand-logo">
      <div className="relative grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#047857] to-[#059669] shadow-lg shadow-emerald-500/20">
        <ShieldCheck className="size-5 text-white" aria-hidden="true" />
      </div>
      <div className="leading-tight">
        <div className={cn("font-heading text-lg font-bold tracking-tight", light ? "text-white" : "text-stone-900")}>
          KaamKavach <span className="text-[#F59E0B]">AI</span>
        </div>
      </div>
    </div>
  );
}

const REC_STYLE: Record<RecordStatus, { cls: string; icon: ReactNode; key: "aiExtracted" | "workerConfirmed" | "officiallyVerified" }> = {
  ai_extracted: {
    cls: "bg-amber-500/10 text-amber-700 border-amber-500/25",
    icon: <Sparkles className="size-3" aria-hidden="true" />,
    key: "aiExtracted",
  },
  worker_confirmed: {
    cls: "bg-emerald-500/10 text-emerald-700 border-emerald-500/25",
    icon: <CheckCircle2 className="size-3" aria-hidden="true" />,
    key: "workerConfirmed",
  },
  officially_verified: {
    cls: "bg-stone-900 text-amber-300 border-stone-900",
    icon: <BadgeCheck className="size-3" aria-hidden="true" />,
    key: "officiallyVerified",
  },
};

export function StatusBadge({ status, testId }: { status: RecordStatus; testId?: string }) {
  const { t } = useI18n();
  const s = REC_STYLE[status];
  return (
    <span
      data-testid={testId ?? `status-badge-${status}`}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", s.cls)}
    >
      {s.icon}
      {t(s.key)}
    </span>
  );
}

const DOC_STYLE: Record<DocStatus, { cls: string; label: string; icon: ReactNode }> = {
  processing: { cls: "bg-emerald-500/10 text-emerald-700 border-emerald-500/25", label: "Extracting…", icon: <Loader2 className="size-3 animate-spin" aria-hidden="true" /> },
  extracted: { cls: "bg-amber-500/10 text-amber-700 border-amber-500/25", label: "Needs review", icon: <Sparkles className="size-3" aria-hidden="true" /> },
  confirmed: { cls: "bg-emerald-500/10 text-emerald-700 border-emerald-500/25", label: "Confirmed", icon: <CheckCircle2 className="size-3" aria-hidden="true" /> },
  failed: { cls: "bg-red-500/10 text-red-700 border-red-500/25", label: "Failed", icon: <AlertTriangle className="size-3" aria-hidden="true" /> },
};

export function DocStatusBadge({ status, testId }: { status: DocStatus; testId?: string }) {
  const s = DOC_STYLE[status];
  return (
    <span data-testid={testId} className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", s.cls)}>
      {s.icon}
      {tr(s.label)}
    </span>
  );
}

export function ConfidencePill({ value, testId }: { value: number; testId?: string }) {
  const p = Math.round(value * 100);
  const cls = p >= 85 ? "text-emerald-700 bg-amber-500/10" : p >= 60 ? "text-amber-700 bg-amber-500/10" : "text-red-700 bg-red-500/10";
  return (
    <span data-testid={testId} className={cn("rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold", cls)} title="AI extraction confidence">
      {p}%
    </span>
  );
}

export function PageHeader({ title, subtitle, actions, testId }: { title: string; subtitle?: string; actions?: ReactNode; testId?: string }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 data-testid={testId ?? "page-title"} className="font-heading text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
          {tr(title)}
        </h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label, value, hint, icon, accent = "blue", testId,
}: { label: string; value: ReactNode; hint?: ReactNode; icon: ReactNode; accent?: "blue" | "teal" | "amber" | "navy"; testId: string }) {
  const ring = {
    blue: "from-emerald-500/15 to-emerald-500/0 text-emerald-600",
    teal: "from-amber-500/15 to-amber-500/0 text-emerald-600",
    amber: "from-amber-500/15 to-amber-500/0 text-amber-600",
    navy: "from-stone-900/10 to-stone-900/0 text-stone-800",
  }[accent];
  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.15 }}
      data-testid={testId}
      className="relative overflow-hidden rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm transition-shadow duration-200 hover:shadow-md"
    >
      <div className={cn("absolute -right-6 -top-6 size-24 rounded-full bg-gradient-to-br", ring)} />
      <div className="relative flex items-start justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">{tr(label)}</span>
        <span className={cn("grid size-9 place-items-center rounded-xl bg-stone-50", ring.split(" ").pop())}>{icon}</span>
      </div>
      <div data-testid={`${testId}-value`} className="relative mt-3 font-mono text-2xl font-bold tracking-tight text-stone-900">
        {value}
      </div>
      {hint && <div className="relative mt-1 text-xs text-stone-500">{hint}</div>}
    </motion.div>
  );
}

export function EmptyState({ title, body, action, testId }: { title: string; body: string; action?: ReactNode; testId: string }) {
  return (
    <div data-testid={testId} className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white/60 px-6 py-12 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
        <FileText className="size-6" aria-hidden="true" />
      </div>
      <h3 className="mt-4 font-heading text-lg font-semibold text-stone-900">{tr(title)}</h3>
      <p className="mt-1 max-w-sm text-sm text-stone-500">{tr(body)}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className, testId }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; testId?: string }) {
  return (
    <section data-testid={testId} className={cn("rounded-2xl border border-stone-200/80 bg-white p-5 shadow-sm", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-heading text-base font-semibold text-stone-900">{typeof title === "string" ? tr(title) : title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-stone-200/70", className)} />;
}
