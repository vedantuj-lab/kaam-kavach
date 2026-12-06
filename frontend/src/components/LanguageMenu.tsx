import { Check, Languages } from "lucide-react";
import { LANGS, tr, useI18n, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// English / हिंदी / मराठी picker. Switching only re-renders text — loaded data and typed drafts stay as they are.
export default function LanguageMenu({ testId = "language-switch", dark = false, className, onChange }: { testId?: string; dark?: boolean; className?: string; onChange?: (l: Lang) => void }) {
  const { lang, setLang } = useI18n();
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid={testId}
        aria-label={tr("Switch language")}
        className={cn(
          "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
          dark ? "border-white/15 text-stone-200 hover:bg-white/10" : "border-stone-200 bg-white text-stone-700 hover:border-emerald-300 hover:text-emerald-700",
          className,
        )}
      >
        <Languages className="size-3.5" aria-hidden="true" />
        {current.label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {LANGS.map((l) => (
          <DropdownMenuItem key={l.code} onClick={() => { setLang(l.code); onChange?.(l.code); }} data-testid={`${testId}-option-${l.code}`} className="justify-between">
            {l.label}
            {l.code === lang && <Check className="size-3.5 text-emerald-600" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
