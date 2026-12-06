import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard, FileUp, BookOpenCheck, Scale, BarChart3, FileBadge2, Bot, UserRound, Lock, Bell, FlaskConical, Languages,
} from "lucide-react";
import { apiGet, apiPost } from "@/lib/api";
import { useI18n, type TKey } from "@/lib/i18n";
import { useWs } from "@/lib/workspace";
import type { AppNotification } from "@/lib/types";
import { queryClient } from "@/lib/queryClient";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Brand } from "@/components/kk";
import { cn } from "@/lib/utils";

const NAV: { to: string; key: TKey; icon: typeof LayoutDashboard; mobile?: boolean }[] = [
  { to: "/app", key: "dashboard", icon: LayoutDashboard, mobile: true },
  { to: "/app/documents", key: "documents", icon: FileUp, mobile: true },
  { to: "/app/ledger", key: "ledger", icon: BookOpenCheck, mobile: true },
  { to: "/app/reconciliation", key: "reconciliation", icon: Scale },
  { to: "/app/analytics", key: "analytics", icon: BarChart3, mobile: true },
  { to: "/app/passport", key: "passport", icon: FileBadge2 },
  { to: "/app/assistant", key: "assistant", icon: Bot, mobile: true },
  { to: "/app/profile", key: "profile", icon: UserRound },
  { to: "/app/privacy", key: "privacy", icon: Lock },
];

function WorkspaceToggle() {
  const { ws, setWs } = useWs();
  const { t } = useI18n();
  return (
    <div className="flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold" role="group" aria-label="Workspace">
      {(["real", "sample"] as const).map((w) => (
        <button
          key={w}
          type="button"
          data-testid={`workspace-toggle-${w}`}
          onClick={() => setWs(w)}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors duration-150",
            ws === w ? (w === "sample" ? "bg-amber-500 text-white shadow" : "bg-[#0B132B] text-white shadow") : "text-slate-600 hover:text-slate-900",
          )}
        >
          {w === "sample" && <FlaskConical className="size-3.5" aria-hidden="true" />}
          <span className="hidden sm:inline">{w === "real" ? t("myRecords") : t("sample")}</span>
          <span className="sm:hidden">{w === "real" ? "Mine" : "Sample"}</span>
        </button>
      ))}
    </div>
  );
}

function LanguageSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <button
      type="button"
      data-testid="language-switch"
      onClick={() => setLang(lang === "en" ? "hi" : "en")}
      className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700"
      aria-label="Switch language"
    >
      <Languages className="size-3.5" aria-hidden="true" />
      {lang === "en" ? "हिंदी" : "English"}
    </button>
  );
}

function Notifications() {
  const { ws, q } = useWs();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data } = useQuery({
    queryKey: ["notifications", ws],
    queryFn: () => apiGet<AppNotification[]>(q("/notifications")),
    refetchInterval: 15000,
  });
  const readAll = useMutation({
    mutationFn: () => apiPost(q("/notifications/read-all")),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", ws] }),
  });
  const unread = (data ?? []).filter((n) => !n.read).length;
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        data-testid="notifications-button"
        className="relative grid size-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:text-blue-700"
        aria-label={t("notifications")}
      >
        <Bell className="size-4" aria-hidden="true" />
        {unread > 0 && (
          <span data-testid="notifications-unread-count" className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-red-500 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="font-heading text-sm font-semibold">{t("notifications")}</span>
          <button data-testid="notifications-mark-read" className="text-xs font-medium text-blue-600 hover:underline" onClick={() => readAll.mutate()}>
            {t("markAllRead")}
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto" data-testid="notifications-list">
          {(data ?? []).length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">No notifications yet.</p>}
          {(data ?? []).map((n) => (
            <button
              key={n.id}
              data-testid={`notification-item-${n.id}`}
              onClick={() => { setOpen(false); if (n.link) navigate(n.link); }}
              className={cn("block w-full border-b px-4 py-3 text-left transition-colors hover:bg-slate-50", !n.read && "bg-blue-50/50")}
            >
              <div className="flex items-center gap-2">
                <span className={cn("size-2 rounded-full", n.kind === "warning" ? "bg-amber-500" : n.kind === "success" ? "bg-teal-500" : "bg-blue-500")} />
                <span className="text-sm font-semibold text-slate-900">{n.title}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">{n.body}</p>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function AppShell() {
  const { t } = useI18n();
  const { isSample } = useWs();
  const loc = useLocation();
  const current = NAV.find((n) => (n.to === "/app" ? loc.pathname === "/app" : loc.pathname.startsWith(n.to)));
  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50">
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-800 bg-[#070D1E] text-slate-200 md:flex" data-testid="sidebar">
        <div>
          <div className="px-5 py-5">
            <Brand light />
            <p className="mt-2 text-[11px] leading-snug text-slate-400">{t("tagline")}</p>
          </div>
          <nav className="mt-2 space-y-1 px-3">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === "/app"}
                data-testid={`nav-${n.key}`}
                className={({ isActive }) =>
                  cn(
                    "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150",
                    isActive ? "bg-[#2563EB] text-white shadow-lg shadow-blue-600/25" : "text-slate-400 hover:bg-white/5 hover:text-white",
                  )
                }
              >
                <n.icon className="size-4.5" aria-hidden="true" />
                {t(n.key)}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="m-3 rounded-xl border border-slate-800 bg-[#111C44] p-3 text-[11px] leading-relaxed text-slate-400">
          <Lock className="mb-1 size-3.5 text-teal-400" aria-hidden="true" />
          Your documents are private to your account. KaamKavach never marks records officially verified without authorised evidence.
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <Brand className="md:hidden [&_.leading-tight]:hidden sm:[&_.leading-tight]:block" />
            <span className="hidden font-heading text-sm font-semibold text-slate-500 md:block" data-testid="topbar-section">
              {current ? t(current.key) : ""}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <WorkspaceToggle />
            <div className="hidden sm:block">
              <LanguageSwitch />
            </div>
            <Notifications />
            <div data-testid="user-menu">
              <UserButton />
            </div>
          </div>
        </header>
        {isSample && (
          <div data-testid="sample-banner" className="flex items-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 sm:px-6">
            <FlaskConical className="size-4 shrink-0" aria-hidden="true" />
            {t("sampleBanner")}
          </div>
        )}
        <main className="flex-1 overflow-y-auto px-4 pb-24 pt-6 sm:px-6 md:pb-10 lg:px-8">
          <div className="mx-auto max-w-7xl animate-fade-up" key={loc.pathname}>
            <div className="mb-4 sm:hidden">
              <LanguageSwitch />
            </div>
            <Outlet />
          </div>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-50 flex justify-around border-t border-slate-800 bg-[#070D1E]/95 px-2 py-2 backdrop-blur-lg md:hidden" data-testid="mobile-nav">
        {NAV.filter((n) => n.mobile).map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === "/app"}
            data-testid={`mobile-nav-${n.key}`}
            className={({ isActive }) => cn("flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-medium", isActive ? "text-white" : "text-slate-400")}
          >
            <n.icon className="size-5" aria-hidden="true" />
            <span className="max-w-16 truncate">{t(n.key)}</span>
          </NavLink>
        ))}
        <MobileMore />
      </nav>
    </div>
  );
}

function MobileMore() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger data-testid="mobile-nav-more" className="flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium text-slate-400">
        <span className="grid size-5 place-items-center text-base leading-none">⋯</span>
        More
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-52 p-1">
        {NAV.filter((n) => !n.mobile).map((n) => (
          <button
            key={n.to}
            data-testid={`mobile-more-${n.key}`}
            onClick={() => { setOpen(false); navigate(n.to); }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
          >
            <n.icon className="size-4" aria-hidden="true" />
            {t(n.key)}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
