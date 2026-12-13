"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExerciseBlock, type Block } from "@/components/exercise-blocks";
import { Button, Card, EmptyState, ErrorState, PageSkeleton } from "@/components/ui";
import { SceneBackground } from "@/components/scenery";
import { ApiError, apiFetch } from "@/lib/api";
import { getChildToken, setChildToken } from "@/lib/child-session";
import { useI18n } from "@/lib/i18n";

interface Section { section_id: string; title: string; source_pages: number[]; blocks: Block[]; original_text: string }
interface BookRes { books: { book_id: string; title: string; direction: string; sections: Section[] }[]; display: { font_size: string; line_spacing: number } }
const FONT: Record<string, string> = { normal: "1.125rem", large: "1.375rem", xlarge: "1.75rem" };

/** Personalised textbook reader: TOC, progress, adjustable text, focus mode, original reference. Only teacher-approved content. */
export default function ChildTextbook() {
  const { t } = useI18n();
  const router = useRouter();
  const [data, setData] = useState<BookRes | null>(null);
  const [failed, setFailed] = useState(false);
  const [idx, setIdx] = useState(0);
  const [size, setSize] = useState(1.2);
  const [space, setSpace] = useState(1.7);
  const [focus, setFocus] = useState(false);
  const [original, setOriginal] = useState(false);

  const load = useCallback(async () => {
    const token = getChildToken();
    if (!token) { router.replace("/child/login"); return; }
    try { const r = await apiFetch<BookRes>("/api/adaptive/child/textbooks", { token }); setData(r); setSize(parseFloat(FONT[r.display.font_size] ?? "1.2")); setSpace(r.display.line_spacing); }
    catch (e) { if (e instanceof ApiError && e.status === 401) { setChildToken(null); router.replace("/child/login"); return; } setFailed(true); }
  }, [router]);
  useEffect(() => { void load(); }, [load]);

  const book = data?.books[0];
  const sec = book?.sections[idx];
  return (
    <div className="relative isolate min-h-screen">
      <SceneBackground variant="hero" fixed />
      <main className="mx-auto max-w-5xl px-4 py-6" dir={book?.direction === "rtl" ? "rtl" : "ltr"}>
        <div className="mb-4 flex items-center justify-between"><h1 className="text-2xl font-extrabold">{t("books.readerTitle")}</h1><Link href="/child" className="underline text-sm">{t("books.back")}</Link></div>
        {failed ? <ErrorState title={t("books.error")} onRetry={() => void load()} /> : !data ? <PageSkeleton /> : !book ? <EmptyState title={t("books.readerNone")} description={t("books.readerTitle")} /> : (
          <div className={focus ? "" : "grid gap-4 md:grid-cols-[220px_1fr]"}>
            {!focus && (
              <nav aria-label={t("books.toc")}><Card><h2 className="font-bold">{t("books.toc")}</h2>
                <ol className="mt-2 space-y-1">{book.sections.map((s, i) => (
                  <li key={s.section_id}><button className={`w-full text-start rounded-lg px-2 py-1 ${i === idx ? "bg-brand-100 font-bold" : ""}`} aria-current={i === idx ? "true" : undefined} onClick={() => setIdx(i)}>{s.title}</button></li>))}</ol>
                <progress className="mt-3 w-full" max={book.sections.length} value={idx + 1} aria-label={t("books.toc")} /></Card></nav>)}
            <Card className="space-y-4">
              <div className="flex flex-wrap gap-3 text-sm">
                <label>{t("books.fontSize")} <input type="range" min={1} max={2} step={0.1} value={size} onChange={(e) => setSize(+e.target.value)} /></label>
                <label>{t("books.spacing")} <input type="range" min={1.3} max={2.4} step={0.1} value={space} onChange={(e) => setSpace(+e.target.value)} /></label>
                <Button size="sm" variant="ghost" aria-pressed={focus} onClick={() => setFocus(!focus)}>{t("books.focus")}</Button>
                <Button size="sm" variant="ghost" aria-pressed={original} onClick={() => setOriginal(!original)}>{original ? t("books.showAdapted") : t("books.showOriginal")}</Button>
              </div>
              {sec && (
                <article style={{ fontSize: `${size}rem`, lineHeight: space }} className="space-y-4">
                  <h2 className="font-extrabold">{sec.title}</h2>
                  {original ? <p>{sec.original_text}</p> : sec.blocks.map((b, i) => <ExerciseBlock key={i} b={b} />)}
                  <p className="text-sm text-ink-soft">{t("books.reference")} : {t("books.pageWord")} {sec.source_pages.join(", ")}</p>
                </article>)}
              <div className="flex justify-between"><Button variant="ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>←</Button><Button variant="ghost" disabled={idx >= book.sections.length - 1} onClick={() => setIdx(idx + 1)}>→</Button></div>
            </Card>
          </div>)}
      </main>
    </div>
  );
}
