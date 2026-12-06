import { Link } from "react-router-dom";
import { SignIn, SignUp } from "@clerk/react";
import { ShieldCheck, FileSearch, Scale, Lock } from "lucide-react";
import { Brand } from "@/components/kk";
import { useI18n, tr } from "@/lib/i18n";

export default function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const { t } = useI18n();
  const points =
    mode === "sign-in"
      ? [
          { icon: FileSearch, text: "Every record links back to its source document and page." },
          { icon: Scale, text: "Possible discrepancies are explained, never framed as accusations." },
          { icon: ShieldCheck, text: "You confirm every value before it enters your Passport." },
        ]
      : [
          { icon: Lock, text: "Your documents stay private to your account." },
          { icon: ShieldCheck, text: "Delete documents or export all your data anytime." },
          { icon: FileSearch, text: "Explore a labelled sample workspace before uploading your own." },
        ];
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0C0A09] p-10 text-white lg:flex">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(4,120,87,0.3),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(217,119,6,0.25),transparent_55%)]" />
        <Link to="/" className="relative" data-testid="auth-brand-link"><Brand light /></Link>
        <div className="relative">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-300">{mode === "sign-in" ? "Welcome back" : "Your data pledge"}</span>
          <h1 className="mt-3 font-heading text-4xl font-bold leading-tight tracking-tight">{t("tagline")}</h1>
          <ul className="mt-8 space-y-4">
            {points.map((p) => (
              <li key={p.text} className="flex items-start gap-3 text-sm text-stone-300">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10"><p.icon className="size-4 text-amber-300" aria-hidden="true" /></span>
                <span className="pt-2">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-stone-500">{tr("Personal work-record tool. Not an official government certificate.")}</p>
      </aside>
      <main className="flex flex-col items-center justify-center gap-6 bg-[#FAF7F0] px-4 py-10">
        <Link to="/" className="lg:hidden" data-testid="auth-brand-link-mobile"><Brand /></Link>
        <div data-testid={`${mode}-component`}>
          {mode === "sign-in" ? (
            <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
          ) : (
            <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
          )}
        </div>
      </main>
    </div>
  );
}
