"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, LogOut } from "lucide-react";
import { Button, Card, EmptyState, ErrorState, LanguageSwitch, PageSkeleton } from "@/components/ui";
import { GuideCharacter } from "@/components/math-visuals";
import { SceneBackground } from "@/components/scenery";
import { SubjectIcon } from "@/components/subjects";
import { ApiError, apiFetch } from "@/lib/api";
import { getChildToken, setChildToken } from "@/lib/child-session";
import { useI18n } from "@/lib/i18n";

interface ChildSpaceMe {
  child: { id: string; pseudonym: string; avatar?: string } | null;
  homework: { id: string; title?: string; language: "fr" | "ar"; representation?: string }[];
}

/** The child's own space: signed in with the identifier + 4-digit code created by their parent. */
export default function ChildHomePage() {
  const { t } = useI18n();
  const router = useRouter();
  const [me, setMe] = useState<ChildSpaceMe | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const token = getChildToken();
    if (!token) {
      router.replace("/child/login");
      return;
    }
    try {
      setMe(await apiFetch<ChildSpaceMe>("/api/child-space/me", { token }));
      setFailed(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setChildToken(null);
        router.replace("/child/login");
        return;
      }
      setFailed(true);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const logout = async () => {
    const token = getChildToken();
    setChildToken(null);
    await apiFetch("/api/child-auth/logout", { method: "POST", token }).catch(() => undefined);
    router.replace("/child/login");
  };

  return (
    <div className="relative isolate min-h-screen">
      <SceneBackground variant="hero" fixed />
      <header className="bg-white/85 backdrop-blur-md border-b border-white px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-10 shadow-soft">
        <p className="font-extrabold">{t("childSpace.title")}</p>
        <div className="flex items-center gap-2">
          <LanguageSwitch compact />
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOut className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("childSpace.logout")}
          </Button>
        </div>
      </header>

      <main id="main" className="max-w-3xl mx-auto p-4 sm:p-8 space-y-6">
        {!me && !failed ? (
          <PageSkeleton />
        ) : failed ? (
          <ErrorState onRetry={load} />
        ) : (
          <>
            <Card tone="lavender" className="p-6 sm:p-8 rounded-[2rem] flex flex-wrap items-center gap-5">
              <span className="grid place-items-center w-24 h-24 rounded-3xl bg-white shadow-soft">
                <GuideCharacter avatar={me?.child?.avatar} size={80} />
              </span>
              <div className="flex-1 min-w-[220px] space-y-1">
                <h1 className="text-2xl sm:text-3xl font-extrabold">{t("childSpace.hello", { name: me?.child?.pseudonym || "" })}</h1>
                <p className="text-ink-soft text-lg">{t("childSpace.linkedBody")}</p>
              </div>
            </Card>

            <nav aria-label={t("adaptive.title")} className="grid gap-3 sm:grid-cols-2">
              <Link href="/child/adaptive" className="rounded-3xl bg-white border-[3px] border-white shadow-soft hover:border-brand-400 p-5 font-bold text-lg">{t("adaptive.title")}</Link>
              <Link href="/child/textbook" className="rounded-3xl bg-white border-[3px] border-white shadow-soft hover:border-brand-400 p-5 font-bold text-lg">{t("books.readerTitle")}</Link>
            </nav>

            <section className="space-y-3" aria-labelledby="hw-title">
              <h2 id="hw-title" className="text-xl font-extrabold flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("childSpace.homeworkTitle")}
              </h2>
              {!me?.homework.length ? (
                <EmptyState illustration="books" title={t("childSpace.noHomeworkTitle")} description={t("childSpace.noHomeworkBody")} />
              ) : (
                <ul className="space-y-3">
                  {me.homework.map((h) => (
                    <li key={h.id}>
                      <Link
                        href={`/child/homework/${h.id}`}
                        className="flex items-center justify-between gap-3 rounded-3xl bg-white border-[3px] border-white shadow-soft hover:border-brand-400 p-5"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <SubjectIcon subject="math" />
                          <span className="font-bold text-lg truncate" lang={h.language} dir="auto">
                            {h.title || t("childSpace.untitled")}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-brand-700 font-bold shrink-0">
                          {t("childSpace.open")} <ArrowRight className="h-5 w-5 rtl-flip" aria-hidden="true" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
