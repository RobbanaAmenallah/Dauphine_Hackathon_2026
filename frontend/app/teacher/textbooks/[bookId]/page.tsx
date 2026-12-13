"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { ExerciseBlock, type Block } from "@/components/exercise-blocks";
import { Badge, Button, Card, ErrorState, PageHeader, PageSkeleton, SectionTitle } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Check { layer: string; name: string; passed: boolean }
interface Personalized { id: string; status: string; version: number; content: { blocks: Block[] }; validation: { status: string; checks: Check[] } }
interface Row { chapter: string; section_id: string; title: string; source_pages: number[]; original: string; personalized: Personalized | null }
interface BookRes { book: { title: string; metadata?: { subject: string; language: string; grade_level: string; keywords: string[]; method: string } }; tree: { chapters: { title: string }[] } }
interface Learner { learner_id: string; label: string }

export default function BookStudio({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = use(params);
  const { t } = useI18n();
  const [book, setBook] = useState<BookRes | null>(null);
  const [learners, setLearners] = useState<Learner[]>([]);
  const [lid, setLid] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadRows = useCallback(async (l: string) => { if (l) setRows((await apiFetch<{ sections: Row[] }>(`/api/textbooks/${bookId}/personalized/${l}`)).sections); }, [bookId]);
  useEffect(() => {
    (async () => {
      try {
        setBook(await apiFetch<BookRes>(`/api/textbooks/${bookId}`));
        const ls = (await apiFetch<{ learners: Learner[] }>("/api/adaptive/learners")).learners;
        setLearners(ls); if (ls[0]) { setLid(ls[0].learner_id); await loadRows(ls[0].learner_id); }
      } catch { setFailed(true); }
    })();
  }, [bookId, loadRows]);

  const adapt = async () => { setBusy(true); try { await apiFetch(`/api/textbooks/${bookId}/adapt/${lid}`, { method: "POST" }); await loadRows(lid); } finally { setBusy(false); } };
  const decide = async (id: string, d: string) => { await apiFetch(`/api/textbooks/personalized/${id}/${d}`, { method: "POST" }); await loadRows(lid); };
  const regen = async (sid: string) => { await apiFetch(`/api/textbooks/${bookId}/sections/${sid}/regenerate/${lid}`, { method: "POST" }); await loadRows(lid); };

  if (failed) return <WorkspaceShell role="teacher"><ErrorState title={t("books.error")} /></WorkspaceShell>;
  if (!book) return <WorkspaceShell role="teacher"><PageSkeleton /></WorkspaceShell>;
  const m = book.book.metadata;
  return (
    <WorkspaceShell role="teacher">
      <Link href="/teacher/textbooks" className="text-sm font-semibold underline">{t("books.back")}</Link>
      <PageHeader title={book.book.title} description={t("books.subtitle")} />
      {m && (
        <Card className="text-sm"><SectionTitle>{t("books.meta")}</SectionTitle>
          <p>{t("books.subject")} : {m.subject === "unknown" ? t("books.unknown") : m.subject} · {t("books.language")} : {m.language} · {t("books.grade")} : {m.grade_level === "unknown" ? t("books.unknown") : m.grade_level}</p>
          <p>{t("books.keywords")} : {m.keywords.join(", ")}</p><p className="text-xs text-ink-soft">{t("books.method")} : {m.method}</p></Card>)}
      <Card className="mt-6 flex flex-wrap items-end gap-3">
        <label><span className="text-sm font-semibold">{t("books.adaptFor")}</span>
          <select className="mt-1 block rounded-xl border border-line p-2" value={lid} onChange={(e) => { setLid(e.target.value); void loadRows(e.target.value); }}>
            {learners.map((l) => <option key={l.learner_id} value={l.learner_id}>{l.label}</option>)}</select></label>
        <Button onClick={() => void adapt()} loading={busy} disabled={!lid}>{t("books.adapt")}</Button>
      </Card>
      <h2 className="mt-6 text-xl font-extrabold">{t("books.studio")}</h2>
      <div className="mt-3 space-y-4">
        {rows.map((r) => (
          <Card key={r.section_id}>
            <div className="mb-2 flex flex-wrap items-center gap-2"><strong>{r.chapter} — {r.title}</strong><Badge>{t("books.sourcePages")} : {r.source_pages.join(", ")}</Badge></div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div><h3 className="font-bold">{t("books.original")}</h3><p className="text-sm">{r.original}</p></div>
              <div><h3 className="font-bold">{t("books.personalized")}</h3>
                {r.personalized ? (
                  <div className="space-y-3">
                    {r.personalized.content.blocks.map((b, i) => <ExerciseBlock key={i} b={b} />)}
                    <div className="flex flex-wrap gap-2"><Badge tone={r.personalized.status === "approved" ? "success" : "warm"}>{t(`books.${r.personalized.status === "approved" ? "approved" : r.personalized.status === "rejected" ? "rejected" : "pending"}`)}</Badge>
                      <Badge tone={r.personalized.validation.status === "passed" ? "success" : "error"}>{t("books.checks")} : {t(r.personalized.validation.status === "passed" ? "books.passed" : "books.notPassed")}</Badge></div>
                    <ul className="text-xs">{r.personalized.validation.checks.map((c, i) => <li key={i}>{c.passed ? "✓" : "✗"} {c.layer} · {c.name}</li>)}</ul>
                    <div className="flex gap-2"><Button size="sm" onClick={() => void decide(r.personalized!.id, "approve")}>{t("books.approve")}</Button>
                      <Button size="sm" variant="ghost" onClick={() => void decide(r.personalized!.id, "reject")}>{t("books.reject")}</Button>
                      <Button size="sm" variant="ghost" onClick={() => void regen(r.section_id)}>{t("books.regenerate")}</Button></div>
                  </div>) : <p className="text-sm">{t("books.noPersonalized")}</p>}</div>
            </div>
          </Card>))}
      </div>
    </WorkspaceShell>
  );
}
