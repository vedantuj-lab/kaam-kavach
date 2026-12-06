import { Fragment, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot, Send, Loader2, Trash2, FileText, Sparkles, User } from "lucide-react";
import { apiDelete, apiGet, apiStream, errorMessage } from "@/lib/api";
import { useWs } from "@/lib/workspace";
import { useI18n, tr } from "@/lib/i18n";
import { queryClient } from "@/lib/queryClient";
import type { ChatMessage } from "@/lib/types";
import { PageHeader } from "@/components/kk";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const SUGGESTIONS = {
  en: ["What are my total earnings by platform?", "Explain my discrepancies", "Which documents am I missing?", "How many active days do I have this financial year?"],
  mr: ["प्लॅटफॉर्मनुसार माझी एकूण कमाई किती आहे?", "माझ्या तफावती समजावून सांगा", "माझे कोणते दस्तऐवज गहाळ आहेत?", "या आर्थिक वर्षात माझे किती सक्रिय दिवस आहेत?"],
  hi: ["प्लेटफ़ॉर्म के अनुसार मेरी कुल कमाई कितनी है?", "मेरे अंतर (discrepancies) समझाइए", "मेरे कौन से दस्तावेज़ छूट गए हैं?", "इस वित्तीय वर्ष में मेरे कितने सक्रिय दिन हैं?"],
};

// Renders **bold** and [source] citation chips; everything else as plain text.
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]{1,80}\])/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
        if (/^\[(R|D)\d+/.test(p))
          return (
            <span key={i} className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 align-middle text-[11px] font-medium text-emerald-700" data-testid="assistant-citation">
              <FileText className="size-3" /> {p.slice(1, -1)}
            </span>
          );
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

export default function Assistant() {
  const { ws, q, isSample } = useWs();
  const { t, lang } = useI18n();
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { data } = useQuery({ queryKey: ["chat", ws], queryFn: () => apiGet<ChatMessage[]>(q("/assistant/history")) });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [data, streaming]);

  const send = useMutation({
    mutationFn: async (message: string) => {
      setPendingUser(message);
      setStreaming("");
      await apiStream(q("/assistant/chat"), { message, language: lang }, (d) => setStreaming((s) => (s ?? "") + d));
    },
    onError: (e) => toast.error(e instanceof Error && e.message ? e.message : errorMessage(e, tr("Assistant unavailable"))),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ["chat", ws] });
      setStreaming(null);
      setPendingUser(null);
    },
  });
  const clear = useMutation({
    mutationFn: () => apiDelete(q("/assistant/history")),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["chat", ws] }); toast.success(tr("Conversation cleared")); },
  });

  const submit = (text: string) => {
    const m = text.trim();
    if (!m || send.isPending) return;
    setInput("");
    send.mutate(m);
  };
  const messages = data ?? [];

  return (
    <div className="flex h-[calc(100dvh-11rem)] flex-col gap-4 md:h-[calc(100dvh-8rem)]">
      <PageHeader
        title={t("assistant")}
        subtitle={t("assistantSub")}
        actions={messages.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => clear.mutate()} data-testid="assistant-clear"><Trash2 className="size-3.5" />{" "}{tr("Clear")}</Button>
        )}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" data-testid="assistant-messages">
          {messages.length === 0 && !pendingUser && (
            <div className="mx-auto max-w-lg py-8 text-center">
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#047857] to-[#059669] text-white shadow-lg"><Bot className="size-7" /></div>
              <h2 className="mt-4 font-heading text-xl font-semibold">{tr("Ask about your work record")}</h2>
              <p className="mt-1 text-sm text-stone-500">{isSample ? tr("You're in the Sample Workspace — answers use fictional demo data.") : tr("Answers use only the documents and records in your account.")}</p>
              <div className="mt-6 grid gap-2 sm:grid-cols-2">
                {SUGGESTIONS[lang].map((s, i) => (
                  <button key={s} onClick={() => submit(s)} data-testid={`assistant-suggestion-${i}`} className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-left text-sm text-stone-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50">
                    <Sparkles className="mb-1 size-3.5 text-emerald-600" /> {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => <Bubble key={m.id} role={m.role} text={m.content} />)}
          {pendingUser && !messages.some((m) => m.role === "user" && m.content === pendingUser && streaming === null) && <Bubble role="user" text={pendingUser} />}
          {streaming !== null && (
            streaming === "" ? (
              <div className="flex items-center gap-2 text-sm text-stone-500" data-testid="assistant-thinking"><Loader2 className="size-4 animate-spin" />{" "}{tr("Reading your records…")}</div>
            ) : <Bubble role="assistant" text={streaming} testId="assistant-streaming" />
          )}
          <div ref={endRef} />
        </div>
        <form className="flex items-end gap-2 border-t bg-stone-50/60 p-3" onSubmit={(e) => { e.preventDefault(); submit(input); }}>
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(input); } }}
            placeholder={t("ask")}
            className="max-h-32 min-h-11 flex-1 resize-none bg-white"
            data-testid="assistant-input"
          />
          <Button type="submit" disabled={!input.trim() || send.isPending} className="h-11 rounded-xl" data-testid="assistant-send">
            {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            <span className="hidden sm:inline">{t("send")}</span>
          </Button>
        </form>
      </div>
    </div>
  );
}

function Bubble({ role, text, testId }: { role: "user" | "assistant"; text: string; testId?: string }) {
  const mine = role === "user";
  return (
    <div className={cn("flex gap-3", mine && "flex-row-reverse")} data-testid={testId ?? `assistant-message-${role}`}>
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", mine ? "bg-stone-200 text-stone-700" : "bg-[#1C1917] text-amber-300")}>
        {mine ? <User className="size-4" /> : <Bot className="size-4" />}
      </span>
      <div className={cn("max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed", mine ? "rounded-tr-sm bg-[#047857] text-white" : "rounded-tl-sm border border-stone-200 bg-stone-50 text-stone-800")}>
        {mine ? text : <RichText text={text} />}
      </div>
    </div>
  );
}
