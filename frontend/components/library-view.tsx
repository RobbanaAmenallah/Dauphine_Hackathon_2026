"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, BookOpen, Search, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";
import { MathVisual } from "./math-visuals";
import { Badge, Button, Card, EmptyState, ErrorState, ForeignText, PageHeader, Segmented, Select, Skeleton, cn, useLabels } from "./ui";

interface Resource {
  id: string;
  title: string;
  chapter: string;
  grade?: string;
  subject?: string;
  concept_id?: string;
  learning_objective?: string;
  language: "fr" | "ar";
  difficulty?: number;
  source_name?: string;
  source_reference?: string;
  usage_permission?: string;
  content?: { sections?: { heading: string; body: string }[]; visual?: Record<string, unknown> };
}
interface Edge {
  source_concept_id: string;
  target_concept_id: string;
  rationale?: string;
}

export function LibraryView({ role }: { role: "parent" | "teacher" }) {
  const router = useRouter();
  const { t, has, locale } = useI18n();
  const labels = useLabels();
  const errorText = useErrorText();
  const [resources, setResources] = useState<Resource[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [children, setChildren] = useState<{ id: string; pseudonym: string; preferred_language?: "fr" | "ar" }[]>([]);
  const [childId, setChildId] = useState("");
  const [targetLang, setTargetLang] = useState<"fr" | "ar">(locale);
  const [chapter, setChapter] = useState("all");
  const [langFilter, setLangFilter] = useState<"all" | "fr" | "ar">("all");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [edges, setEdges] = useState<Edge[]>([]);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [r, c] = await Promise.all([apiFetch<Resource[]>("/api/resources"), apiFetch<typeof children>("/api/children")]);
      setResources(r);
      setChildren(c);
      if (c.length) {
        setChildId(c[0].id);
        if (c[0].preferred_language) setTargetLang(c[0].preferred_language);
      }
      if (role === "teacher") {
        const g = await apiFetch<{ relationships: Edge[] }>("/api/concepts?relationship=PREREQUISITE").catch(() => ({ relationships: [] }));
        setEdges(g.relationships);
      }
    } catch {
      setFailed(true);
    }
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  const chapterLabel = (ch: string) => {
    const k = `library.chapter.${ch.replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "")}`;
    return has(k) ? t(k) : ch;
  };

  const chapters = useMemo(() => ["all", ...Array.from(new Set((resources || []).map((r) => r.chapter)))], [resources]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (resources || []).filter(
      (r) =>
        (chapter === "all" || r.chapter === chapter) &&
        (langFilter === "all" || r.language === langFilter) &&
        (!q || [r.title, r.learning_objective, labels.concept(r.concept_id)].some((x) => x?.toLowerCase().includes(q))),
    );
  }, [resources, chapter, langFilter, query, labels]);

  const adapt = async (resourceId: string) => {
    if (!childId) {
      toast.error(t("library.needChild"));
      return;
    }
    setBusyId(resourceId);
    try {
      const v = await apiFetch<{ id: string }>(`/api/resources/${resourceId}/adapt`, {
        method: "POST",
        json: { child_id: childId, target_language: targetLang },
      });
      toast.success(t("library.adapted"));
      router.push(`/parent/homework/${v.id}`);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader title={t("common.nav.library")} description={t("library.intro")} illustration="books" />

      <Card className="space-y-4">
        <div className="grid gap-4 md:grid-cols-[1fr_auto] items-end">
          <label className="relative block">
            <span className="sr-only">{t("common.search")}</span>
            <Search className="absolute top-1/2 -translate-y-1/2 start-3.5 h-5 w-5 text-ink-faint" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("library.searchPlaceholder")}
              className="w-full rounded-xl border border-line-strong bg-white ps-11 pe-4 py-3 text-[0.95rem] focus:border-brand-500 focus:ring-4 focus:ring-brand-100 outline-none"
            />
          </label>
          <Segmented
            label={t("library.resourceLanguage")}
            value={langFilter}
            onChange={setLangFilter}
            options={[
              { id: "all", label: t("common.all") },
              { id: "fr", label: t("common.langName.fr") },
              { id: "ar", label: t("common.langName.ar") },
            ]}
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("library.chapters")}>
          {chapters.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChapter(ch)}
              aria-pressed={chapter === ch}
              className={cn(
                "px-4 py-2 rounded-full text-sm font-semibold border cursor-pointer transition-colors",
                chapter === ch ? "bg-brand-600 text-white border-brand-600" : "bg-white border-line-strong text-ink-soft hover:border-brand-300",
              )}
            >
              {ch === "all" ? t("library.allChapters") : chapterLabel(ch)}
            </button>
          ))}
        </div>
        {role === "parent" && children.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-line">
            <Select label={t("library.adaptFor")} value={childId} onChange={(e) => setChildId(e.target.value)}>
              {children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.pseudonym}
                </option>
              ))}
            </Select>
            <Select label={t("common.contentLanguage")} value={targetLang} onChange={(e) => setTargetLang(e.target.value as "fr" | "ar")}>
              <option value="fr">{t("common.langName.fr")}</option>
              <option value="ar">{t("common.langName.ar")}</option>
            </Select>
          </div>
        )}
      </Card>

      {failed ? (
        <ErrorState onRetry={load} />
      ) : !resources ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-72" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState illustration="search" title={t("library.emptyTitle")} description={t("library.emptyBody")} />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((r) => (
            <Card key={r.id} className="flex flex-col gap-4 p-0 overflow-hidden" interactive>
              <div className="bg-surface px-5 pt-5 pb-3 min-h-[120px] grid place-items-center overflow-hidden" aria-hidden="true">
                {r.content?.visual ? (
                  <div className="scale-[0.8] origin-center pointer-events-none">
                    <MathVisual visual={r.content.visual as never} />
                  </div>
                ) : (
                  <BookOpen className="h-10 w-10 text-brand-300" />
                )}
              </div>
              <div className="px-5 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="sage">{chapterLabel(r.chapter)}</Badge>
                  <Badge tone="neutral">{t(`common.langName.${r.language}`)}</Badge>
                  {r.concept_id && <Badge tone="purple">{labels.concept(r.concept_id)}</Badge>}
                </div>
                <h2 className="font-extrabold text-lg">
                  <ForeignText text={r.title} lang={r.language} />
                </h2>
                {r.learning_objective && <ForeignText text={r.learning_objective} lang={r.language} className="block text-sm text-ink-soft" />}
                <p className="text-xs text-ink-faint">{t("library.demoSource")}</p>
              </div>
              {role === "parent" && (
                <div className="px-5 pb-5">
                  <Button variant="secondary" className="w-full" loading={busyId === r.id} onClick={() => adapt(r.id)}>
                    <Sparkles className="h-4 w-4" aria-hidden="true" /> {t("library.requestAdapted")}
                  </Button>
                </div>
              )}
              {role === "teacher" && <div className="pb-2" />}
            </Card>
          ))}
        </div>
      )}

      {role === "teacher" && edges.length > 0 && (
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl font-extrabold">{t("library.graphTitle")}</h2>
            <p className="text-sm text-ink-soft">{t("library.graphIntro")}</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {edges.slice(0, 15).map((e, i) => (
              <Card key={i} className="p-4 space-y-1.5">
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  <span className="text-brand-700">{labels.concept(e.source_concept_id)}</span>
                  <ArrowRight className="h-4 w-4 text-ink-faint rtl-flip" aria-label={t("library.prerequisiteOf")} />
                  <span>{labels.concept(e.target_concept_id)}</span>
                </p>
                {e.rationale && <ForeignText text={e.rationale} className="block text-xs text-ink-soft" />}
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
