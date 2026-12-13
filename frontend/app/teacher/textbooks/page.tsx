"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, X as XIcon } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Button, Card, EmptyState, ErrorState, InfoNote, PageHeader, PageSkeleton, SectionTitle } from "@/components/ui";
import { apiUpload, apiFetch, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Step { name: string; status: string; error?: string | null }
interface Book { id: string; title: string; version: number; page_count: number; status: string; metadata?: { subject: string; language: string } }
interface UploadRes { duplicate: boolean; book: Book; job: { steps: Step[] } }

export default function TextbooksPage() {
  const { t } = useI18n();
  const [books, setBooks] = useState<Book[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [err, setErr] = useState("");
  const [dup, setDup] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try { setBooks((await apiFetch<{ books: Book[] }>("/api/textbooks")).books); setFailed(false); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const send = async (file: File) => {
    setBusy(true); setErr(""); setDup(false); setSteps([]);
    try {
      const form = new FormData(); form.append("file", file);
      const r = await apiUpload<UploadRes>("/api/textbooks", form);
      setSteps(r.job?.steps ?? []); setDup(r.duplicate); await load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : t("books.error")); } finally { setBusy(false); }
  };

  return (
    <WorkspaceShell role="teacher">
      <PageHeader title={t("books.title")} description={t("books.subtitle")} />
      <Card className="space-y-3">
        <label className="font-semibold" htmlFor="pdf">{t("books.fileLabel")}</label>
        <input id="pdf" ref={input} type="file" accept="application/pdf" className="block" onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} />
        {busy && <p role="status" className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" aria-hidden />{t("books.uploading")}</p>}
        {err && <p role="alert" className="text-candy-700">{err}</p>}
        {dup && <InfoNote>{t("books.duplicate")}</InfoNote>}
        {steps.length > 0 && (
          <ol className="flex flex-wrap gap-2" aria-label="pipeline">{steps.map((s) => (
            <li key={s.name} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
              {s.status === "done" ? <Check className="size-4 text-mint-700" aria-label={t("books.done")} /> : <XIcon className="size-4 text-candy-700" aria-label={t("books.failed")} />}
              {t(`books.step_${s.name}`)}</li>))}</ol>)}
      </Card>
      <div className="mt-6">
        {failed ? <ErrorState title={t("books.error")} onRetry={() => void load()} /> : !books ? <PageSkeleton /> : books.length === 0 ? <EmptyState title={t("books.empty")} description={t("books.subtitle")} /> : (
          <ul className="grid gap-4 md:grid-cols-2">{books.map((b) => (
            <li key={b.id}><Card className="space-y-2">
              <SectionTitle>{b.title}</SectionTitle>
              <div className="flex flex-wrap gap-2"><Badge>{t("books.version")} {b.version}</Badge><Badge>{b.page_count} {t("books.pages")}</Badge>
                {b.metadata && <Badge tone="purple">{b.metadata.subject === "unknown" ? t("books.unknown") : b.metadata.subject}</Badge>}</div>
              <Link href={`/teacher/textbooks/${b.id}`}><Button variant="secondary">{t("books.open")}</Button></Link>
            </Card></li>))}</ul>)}
      </div>
    </WorkspaceShell>
  );
}
