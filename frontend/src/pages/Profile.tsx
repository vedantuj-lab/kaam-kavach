import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useUser } from "@clerk/react";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { apiGet, apiPut, errorMessage } from "@/lib/api";
import { useI18n, tr, LANGS, type Lang } from "@/lib/i18n";
import { queryClient } from "@/lib/queryClient";
import type { Profile as ProfileData } from "@/lib/types";
import { PageHeader, Panel, Skeleton } from "@/components/kk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const EMPTY: ProfileData = { full_name: "", city: "", state: "", work_type: "", phone: "", preferred_language: "en", consent_ai_processing: true };
const WORK_TYPES = ["Food / grocery delivery", "Ride-hailing driver", "Bike taxi", "Logistics / parcel delivery", "Home services", "Freelance / online work", "Other"];

export default function Profile() {
  const { t, setLang } = useI18n();
  const { user } = useUser();
  const { data, isLoading } = useQuery({ queryKey: ["profile"], queryFn: () => apiGet<ProfileData>("/profile") });
  const [f, setF] = useState<ProfileData>(EMPTY);
  useEffect(() => {
    if (data) setF({ ...data, full_name: data.full_name || user?.fullName || "" });
  }, [data, user?.fullName]);
  const save = useMutation({
    mutationFn: () => apiPut<ProfileData>("/profile", f),
    onSuccess: (p) => { toast.success(tr("Profile saved")); setLang(p.preferred_language); queryClient.invalidateQueries({ queryKey: ["profile"] }); queryClient.invalidateQueries({ queryKey: ["dashboard"] }); },
    onError: (e) => toast.error(errorMessage(e, tr("Could not save profile"))),
  });
  const text = (k: "full_name" | "city" | "state" | "phone", label: string, ph = "") => (
    <div className="space-y-1.5">
      <Label htmlFor={k}>{tr(label)}</Label>
      <Input id={k} value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`profile-${k}`} />
    </div>
  );
  return (
    <div className="space-y-6">
      <PageHeader title={t("profile")} subtitle={t("profileSub")} />
      {isLoading ? <Skeleton className="h-80" /> : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Panel title={tr("Worker details")} testId="profile-form">
            <form className="grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
              <div className="sm:col-span-2">{text("full_name", "Full name (as on Passport)")}</div>
              {text("city", "City", "e.g. Bengaluru")}
              {text("state", "State", "e.g. Karnataka")}
              {text("phone", "Phone (optional)", "+91")}
              <div className="space-y-1.5">
                <Label>{tr("Primary work type")}</Label>
                <Select value={f.work_type || ""} onValueChange={(v: string) => setF({ ...f, work_type: v })}>
                  <SelectTrigger className="w-full" data-testid="profile-work-type"><SelectValue>{(v) => (v ? tr(v as string) : tr("Select work type"))}</SelectValue></SelectTrigger>
                  <SelectContent>{WORK_TYPES.map((w) => <SelectItem key={w} value={w}>{tr(w)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{tr("Preferred language")}</Label>
                <Select value={f.preferred_language} onValueChange={(v: string) => setF({ ...f, preferred_language: v as Lang })}>
                  <SelectTrigger className="w-full" data-testid="profile-language"><SelectValue>{(v) => LANGS.find((l) => l.code === v)?.label ?? "English"}</SelectValue></SelectTrigger>
                  <SelectContent>{LANGS.map((l) => <SelectItem key={l.code} value={l.code} data-testid={`profile-language-${l.code}`}>{l.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <label className="flex items-start gap-3 rounded-xl border bg-stone-50 p-3 text-sm sm:col-span-2">
                <Checkbox checked={f.consent_ai_processing} onCheckedChange={(c) => setF({ ...f, consent_ai_processing: !!c })} data-testid="profile-consent" />
                <span className="text-stone-700">{tr("I agree that my uploaded documents are processed by AI (Google Gemini) solely to extract my work records.")}</span>
              </label>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={save.isPending} data-testid="profile-save" className="rounded-full">
                  {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} {t("save")}
                </Button>
              </div>
            </form>
          </Panel>
          <Panel title={tr("Account")} testId="profile-account">
            <div className="flex items-center gap-3">
              {user?.imageUrl && <img src={user.imageUrl} alt="" className="size-12 rounded-full" />}
              <div>
                <div className="font-semibold" data-testid="profile-account-name">{user?.fullName}</div>
                <div className="text-sm text-stone-500" data-testid="profile-account-email">{user?.primaryEmailAddress?.emailAddress}</div>
              </div>
            </div>
            <p className="mt-4 text-xs text-stone-500">{tr("Your records are linked to this account only. Use the menu at the top right to manage your account or sign out.")}</p>
          </Panel>
        </div>
      )}
    </div>
  );
}
