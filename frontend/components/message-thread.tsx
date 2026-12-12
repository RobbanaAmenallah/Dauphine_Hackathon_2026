"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useErrorText, useI18n } from "@/lib/i18n";
import { Button, Card, EmptyState, ErrorState, PageHeader, Select, Skeleton, Textarea, cn } from "./ui";

interface Message {
  id: string;
  sender_id: string;
  body: string;
  created_at?: string;
}
interface Contact {
  id: string;
  display_name: string;
  classroom_name?: string;
}

/**
 * Parent ↔ teacher conversation about one child. Messages are always displayed in the
 * language they were written in (dir="auto" + isolation); they are never machine-translated silently.
 */
export function MessagesPage({ role }: { role: "parent" | "teacher" }) {
  const { user } = useAuth();
  const { t, formatDate } = useI18n();
  const errorText = useErrorText();
  const [children, setChildren] = useState<{ id: string; pseudonym: string }[]>([]);
  const [childId, setChildId] = useState("");
  const [thread, setThread] = useState<{ messages: Message[]; contacts: Contact[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiFetch<{ id: string; pseudonym: string }[]>("/api/children")
      .then((c) => {
        setChildren(c);
        if (c.length) setChildId(c[0].id);
        else setThread({ messages: [], contacts: [] });
      })
      .catch(() => setFailed(true));
  }, []);

  const load = useCallback(async (cid: string) => {
    try {
      setThread(await apiFetch<{ messages: Message[]; contacts: Contact[] }>(`/api/messages?child_id=${cid}`));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (childId) load(childId);
  }, [childId, load]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [thread?.messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() || !thread?.contacts.length) return;
    setBusy(true);
    try {
      await apiFetch("/api/messages", {
        method: "POST",
        json: { child_id: childId, recipient_id: thread.contacts[0].id, body: body.trim() },
      });
      setBody("");
      load(childId);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const contact = thread?.contacts[0];

  return (
    <div className="space-y-8 max-w-4xl">
      <PageHeader
        title={t(role === "parent" ? "messages.titleParent" : "messages.titleTeacher")}
        description={t("messages.intro")}
        illustration="messages"
        actions={
          children.length > 1 ? (
            <div className="min-w-[200px]">
              <Select label={t(role === "parent" ? "parent.chooseChild" : "messages.chooseStudent")} value={childId} onChange={(e) => setChildId(e.target.value)}>
                {children.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.pseudonym}
                  </option>
                ))}
              </Select>
            </div>
          ) : undefined
        }
      />
      {failed ? (
        <ErrorState onRetry={() => childId && load(childId)} />
      ) : !thread ? (
        <Skeleton className="h-96" />
      ) : !contact ? (
        <EmptyState
          illustration="connect"
          title={t(role === "parent" ? "messages.noTeacherTitle" : "messages.noParentTitle")}
          description={t(role === "parent" ? "messages.noTeacherBody" : "messages.noParentBody")}
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-4 border-b border-line bg-surface">
            <span className="grid place-items-center w-10 h-10 rounded-full bg-brand-100 text-brand-800 font-bold" aria-hidden="true">
              {contact.display_name.slice(0, 1)}
            </span>
            <div>
              <p className="font-bold" dir="auto">
                {contact.display_name}
              </p>
              {contact.classroom_name && (
                <p className="text-xs text-ink-soft" dir="auto">
                  {contact.classroom_name}
                </p>
              )}
            </div>
          </div>
          <div className="px-5 py-5 space-y-3 max-h-[28rem] overflow-y-auto bg-white" role="log" aria-live="polite" aria-label={t("messages.conversation")}>
            {thread.messages.length === 0 && <p className="text-sm text-ink-soft py-8 text-center">{t("messages.start")}</p>}
            {thread.messages.map((m) => {
              const mine = m.sender_id === user?.id;
              return (
                <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[80%] rounded-2xl px-4 py-2.5 text-[0.95rem] space-y-1", mine ? "bg-brand-600 text-white rounded-ee-md" : "bg-surface border border-line rounded-es-md")}>
                    <p dir="auto" className="whitespace-pre-wrap [unicode-bidi:plaintext]">
                      {m.body}
                    </p>
                    {m.created_at && <p className={cn("text-[11px]", mine ? "text-white/70" : "text-ink-faint")}>{formatDate(m.created_at)}</p>}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>
          <form onSubmit={send} className="p-4 border-t border-line bg-surface space-y-3">
            <Textarea aria-label={t("messages.write")} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("messages.placeholder")} dir="auto" />
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-ink-soft">{t("messages.languageNote")}</p>
              <Button type="submit" loading={busy} disabled={!body.trim()}>
                <Send className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("common.send")}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
