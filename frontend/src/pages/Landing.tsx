import { Link } from "react-router-dom";
import { Show } from "@clerk/react";
import { motion } from "motion/react";
import {
  ScanLine, BookOpenCheck, Scale, BarChart3, FileBadge2, Bot, ShieldCheck, ArrowRight, CheckCircle2, Sparkles, Lock, Languages,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Brand } from "@/components/kk";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const FEATURES = [
  { icon: ScanLine, title: "Smart Document Intelligence", body: "Upload PDF, JPG, PNG or CSV statements. Gemini AI extracts platform, dates, earnings, incentives, deductions and payouts — with a confidence score for every field." },
  { icon: BookOpenCheck, title: "Universal Work Ledger", body: "Every platform in one evidence-linked ledger. Each record keeps its source document and page, and a clear AI Extracted → Worker Confirmed status." },
  { icon: Scale, title: "Reconciliation Engine", body: "Spots possible duplicates, missing months and payout differences — with the calculation shown. Neutral language, never accusations." },
  { icon: BarChart3, title: "Earnings & Engagement", body: "Platform-wise and monthly analytics by financial year, engagement-day credits, and a transparent methodology you can read." },
  { icon: FileBadge2, title: "Work Evidence Passport", body: "A professional PDF of your earnings, platforms, sources, confirmation status and discrepancies — ready to share when you need proof of work." },
  { icon: Bot, title: "KaamKavach AI Assistant", body: "Ask in English or Hindi. Answers come only from your own records, with source references — no invented numbers or legal claims." },
];

export default function Landing() {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="min-h-dvh bg-[#FAF7F0]">
      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
          <Brand light />
          <div className="flex items-center gap-2">
            <button
              data-testid="landing-language-switch"
              onClick={() => setLang(lang === "en" ? "hi" : "en")}
              className="hidden items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-stone-200 transition-colors hover:bg-white/10 sm:flex"
            >
              <Languages className="size-3.5" aria-hidden="true" /> {lang === "en" ? "हिंदी" : "English"}
            </button>
            <Show when="signed-out">
              <Link to="/sign-in" data-testid="landing-signin-link" className={cn(buttonVariants({ variant: "ghost" }), "text-white hover:bg-white/10 hover:text-white")}>
                {t("signIn")}
              </Link>
              <Link to="/sign-up" data-testid="landing-register-link" className={cn(buttonVariants(), "rounded-full bg-white text-[#1C1917] hover:bg-stone-100")}>
                Register
              </Link>
            </Show>
            <Show when="signed-in">
              <Link to="/app" data-testid="landing-open-dashboard" className={cn(buttonVariants(), "rounded-full bg-white text-[#1C1917] hover:bg-stone-100")}>
                Open dashboard <ArrowRight className="size-4" />
              </Link>
            </Show>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[#0C0A09] pb-24 pt-32 text-white sm:pt-36">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(4,120,87,0.28),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(217,119,6,0.22),transparent_50%)]" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:44px_44px]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-[1.15fr_1fr]">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300">
              <Sparkles className="size-3.5" aria-hidden="true" /> For India's gig workers · Powered by Gemini AI
            </span>
            <h1 className="mt-6 font-heading text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl" data-testid="landing-hero-title">
              One worker. Many platforms.
              <span className="block bg-gradient-to-r from-[#34D399] to-[#FBBF24] bg-clip-text text-transparent">One evidence-linked record.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-300 sm:text-lg">
              KaamKavach AI turns your scattered payout screenshots, statements and CSVs into an organised, confirmable work record — and a Work Evidence Passport you control.
            </p>
            <p className="mt-3 font-heading text-lg font-semibold text-amber-300" data-testid="landing-tagline">{t("tagline")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/sign-up" data-testid="landing-cta-register" className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full bg-[#047857] px-6 text-base shadow-lg shadow-emerald-600/30 hover:bg-emerald-500")}>
                {t("getStarted")} <ArrowRight className="size-4" />
              </Link>
              <Link to="/sign-in" data-testid="landing-cta-signin" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 rounded-full border-white/20 bg-white/5 px-6 text-base text-white hover:bg-white/10 hover:text-white")}>
                {t("signIn")}
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-stone-400">
              {["Private to your account", "You confirm every record", "Not an official certificate — your personal evidence"].map((x) => (
                <span key={x} className="flex items-center gap-1.5"><CheckCircle2 className="size-3.5 text-amber-400" aria-hidden="true" /> {x}</span>
              ))}
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1 }} className="relative">
            <div className="animate-float-slow rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur-xl" data-testid="landing-passport-preview">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-amber-300">Work Evidence Passport</div>
                  <div className="mt-1 font-heading text-lg font-semibold">FY 2025-26 · Sample worker</div>
                </div>
                <FileBadge2 className="size-8 text-emerald-300" aria-hidden="true" />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#1C1917]/80 p-4">
                  <div className="text-[11px] text-stone-400">Total earnings</div>
                  <div className="mt-1 font-mono text-2xl font-bold">₹26,000</div>
                </div>
                <div className="rounded-2xl bg-[#1C1917]/80 p-4">
                  <div className="text-[11px] text-stone-400">Possible difference</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-amber-300">₹800</div>
                </div>
              </div>
              <div className="mt-4 space-y-2.5">
                {[["Platform A", 12000, "bg-[#059669]"], ["Platform B", 8500, "bg-[#F59E0B]"], ["Platform C", 5500, "bg-[#FCD34D]"]].map(([p, v, c]) => (
                  <div key={p as string}>
                    <div className="flex justify-between text-xs"><span className="text-stone-300">{p}</span><span className="font-mono">₹{(v as number).toLocaleString("en-IN")}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-white/10"><div className={cn("h-full rounded-full", c as string)} style={{ width: `${((v as number) / 12000) * 100}%` }} /></div>
                  </div>
                ))}
              </div>
              <div className="relative mt-5 overflow-hidden rounded-2xl border border-white/10 bg-[#1C1917]/60 p-3 text-xs text-stone-300">
                <div className="absolute inset-x-0 h-0.5 animate-scan bg-gradient-to-r from-transparent via-amber-300 to-transparent" />
                <div className="flex items-center gap-2"><ScanLine className="size-4 text-amber-300" aria-hidden="true" /> statement_may.pdf · page 2 · confidence 96%</div>
              </div>
              <p className="mt-3 text-[10px] text-stone-500">Illustrative sample. Not an official government certificate.</p>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-widest text-[#059669]">The problem</span>
          <h2 className="mt-2 font-heading text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">Gig work leaves records scattered across apps, screenshots and bank SMS.</h2>
          <p className="mt-4 text-stone-600">When a worker needs proof of income, wants to check a payout, or prepare for a scheme enrolment, that evidence is hard to gather. KaamKavach gives you one organised, source-linked record — owned by you.</p>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: i * 0.05 }}
              whileHover={{ y: -3 }}
              data-testid={`landing-feature-${i}`}
              className={cn("rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-lg", i === 0 && "lg:row-span-1 border-emerald-200 bg-gradient-to-br from-emerald-50 to-white")}
            >
              <div className="grid size-11 place-items-center rounded-xl bg-[#1C1917] text-white"><f.icon className="size-5" aria-hidden="true" /></div>
              <h3 className="mt-4 font-heading text-lg font-semibold text-stone-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <h2 className="font-heading text-3xl font-bold tracking-tight text-stone-900">How it works</h2>
          <ol className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-4">
            {[
              ["Register", "Sign in securely with Google."],
              ["Upload", "Add statements, payout screenshots or CSV exports."],
              ["Review & confirm", "Check AI-extracted values, correct and confirm."],
              ["Get your Passport", "See ledger, discrepancies and analytics; download the PDF."],
            ].map(([h, b], i) => (
              <li key={h} className="relative rounded-2xl border border-stone-200 p-5" data-testid={`landing-step-${i}`}>
                <span className="font-mono text-sm font-bold text-[#047857]">0{i + 1}</span>
                <h3 className="mt-2 font-heading text-lg font-semibold">{h}</h3>
                <p className="mt-1 text-sm text-stone-600">{b}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="grid gap-6 rounded-3xl bg-[#1C1917] p-8 text-white sm:p-12 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <h2 className="font-heading text-3xl font-bold tracking-tight">Built on honesty, not hype.</h2>
            <ul className="mt-6 space-y-3 text-sm text-stone-300">
              {[
                "Records are 'Officially Verified' only with authorised evidence — never by AI alone.",
                "Differences are shown as possible discrepancies with the calculation. We never accuse platforms of fraud.",
                "We do not claim or guarantee eligibility for any government benefit.",
                "A clearly-labelled sample workspace lets you explore without mixing demo data with yours.",
              ].map((x) => (
                <li key={x} className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden="true" /> {x}</li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-6">
            <Lock className="size-6 text-amber-300" aria-hidden="true" />
            <p className="text-sm text-stone-300">Your documents are stored privately and only you can access them. Delete any document or export all your data anytime from the Privacy Centre.</p>
            <Link to="/sign-up" data-testid="landing-bottom-cta" className={cn(buttonVariants({ size: "lg" }), "h-11 w-fit rounded-full bg-[#059669] hover:bg-emerald-500")}>
              Create your record <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-stone-200 py-8 text-center text-xs text-stone-500">
        KaamKavach AI · {t("tagline")} · Personal work-record tool. Not an official government certificate.
      </footer>
    </div>
  );
}
