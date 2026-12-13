"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Check, Eye, NotebookPen, Search, Sparkles, X } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { AccommodationChips, Badge, Button, Card, EmptyState, ForeignText, PageHeader, PageSkeleton, Textarea, cn, useLabels } from "@/components/ui";
import { GuideCharacter } from "@/components/math-visuals";
import { RecommendationCard, type Recommendation } from "@/components/recommendation-card";
import { apiFetch } from "@/lib/api";
import { TeacherAssessmentSummary } from "@/components/assessment/teacher-summary";
import { useErrorText, useI18n } from "@/lib/i18n";

interface Student {
  id: string;
  pseudonym: string;
  avatar?: string;
}
interface Profile {
  child: { id: string; pseudonym: string; avatar?: string; grade?: string };
  accessibility?: { required_accommodations?: string[] };
  indicators?: { text: string }[];
  recommendations?: (Recommendation & { id: string })[];
  observations?: { id: string; author_role: string; content: string; created_at?: string }[];
  current_concept?: { id: string } | null;
}

function TeacherStudentsInner() {
  const params = useSearchParams();
  const { t, locale, formatDate } = useI18n();
  const labels = useLabels();
  const errorText = useErrorText();
  const [students, setStudents] = useState<Student[] | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(params.get("child") || "");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [obsText, setObsText] = useState("");
  const [obsError, setObsError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<Student[]>("/api/children")
      .then((list) => {
        setStudents(list);
        setSelectedId((cur) => cur || list[0]?.id || "");
      })
      .catch(() => setStudents([]));
  }, []);

  const loadProfile = useCallback(async (cid: string) => {
    if (!cid) return;
    setProfile(null);
    try {
      setProfile(await apiFetch<Profile>(`/api/children/${cid}/profile`));
    } catch (err) {
      toast.error(errorText(err));
    }
  }, [errorText]);

  useEffect(() => {
    if (selectedId) loadProfile(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, locale]);

  const decide = async (recId: string, status: "accepted" | "rejected") => {
    try {
      await apiFetch(`/api/recommendations/${recId}/decide`, { method: "POST", json: { status } });
      toast.success(t("reco.decided"));
      loadProfile(selectedId);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const addObs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsText.trim()) {
      setObsError(t("errors.required"));
      return;
    }
    setObsError(undefined);
    setBusy(true);
    try {
      await apiFetch("/api/observations", {
        method: "POST",
        json: { child_id: selectedId, content: obsText.trim(), context: "classroom", shared: true },
      });
      setObsText("");
      toast.success(t("students.obsShared"));
      loadProfile(selectedId);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const shown = useMemo(
    () => (students || []).filter((s) => !query.trim() || s.pseudonym.toLowerCase().includes(query.trim().toLowerCase())),
    [students, query],
  );

  if (!students) return <PageSkeleton />;

  return (
    <div className="space-y-8">
      <PageHeader title={t("students.title")} description={t("students.intro")} illustration="teacher" />
      {students.length === 0 ? (
        <EmptyState illustration="connect" title={t("students.emptyTitle")} description={t("students.emptyBody")} />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <aside className="lg:col-span-3 space-y-3">
            <label className="relative block">
              <span className="sr-only">{t("common.search")}</span>
              <Search className="absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-ink-faint" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("common.searchPlaceholder")}
                className="w-full rounded-xl border border-line-strong bg-white ps-9 pe-3 py-2.5 text-sm focus:border-brand-500 focus:ring-4 focus:ring-brand-100 outline-none"
              />
            </label>
            <ul className="space-y-1.5" aria-label={t("students.listAria")}>
              {shown.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(s.id)}
                    aria-pressed={selectedId === s.id}
                    className={cn(
                      "w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-start cursor-pointer transition-colors",
                      selectedId === s.id ? "bg-white shadow-soft border border-brand-200" : "hover:bg-white/70",
                    )}
                  >
                    <GuideCharacter avatar={s.avatar} size={34} />
                    <span className="font-semibold">{s.pseudonym}</span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          {!profile ? (
            <div className="lg:col-span-9">
              <PageSkeleton />
            </div>
          ) : (
            <>
              <div className="lg:col-span-6 space-y-6">
                <Card className="flex flex-wrap items-center gap-4">
                  <span className="grid place-items-center w-16 h-16 rounded-2xl bg-brand-50">
                    <GuideCharacter avatar={profile.child.avatar} size={54} />
                  </span>
                  <div className="flex-1 min-w-[200px] space-y-1.5">
                    <h2 className="text-2xl font-extrabold">{profile.child.pseudonym}</h2>
                    <p className="text-sm text-ink-soft">
                      {labels.grade(profile.child.grade)}
                      {profile.current_concept ? ` · ${t("profile.currentGoal")} ${labels.concept(profile.current_concept.id)}` : ""}
                    </p>
                    <AccommodationChips items={profile.accessibility?.required_accommodations} />
                  </div>
                </Card>

                <TeacherAssessmentSummary childId={profile.child.id} />

                <section className="space-y-3">
                  <h3 className="text-lg font-extrabold flex items-center gap-2">
                    <Eye className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("profile.observedTitle")}
                  </h3>
                  {profile.indicators?.length ? (
                    <ul className="grid sm:grid-cols-2 gap-3">
                      {profile.indicators.map((ind, i) => (
                        <li key={i} className="rounded-2xl bg-white border border-line p-4 text-sm">
                          {ind.text}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Card className="text-sm text-ink-soft">{t("profile.observedEmpty")}</Card>
                  )}
                </section>

                <section className="space-y-3">
                  <h3 className="text-lg font-extrabold flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("students.recosTitle")}
                  </h3>
                  {profile.recommendations?.length ? (
                    profile.recommendations.map((r) => (
                      <RecommendationCard
                        key={r.id}
                        rec={r}
                        footer={
                          r.status === "proposed" ? (
                            <div className="flex gap-2 pt-1">
                              <Button size="sm" onClick={() => decide(r.id, "accepted")}>
                                <Check className="h-4 w-4" aria-hidden="true" /> {t("reco.accept")}
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => decide(r.id, "rejected")}>
                                <X className="h-4 w-4" aria-hidden="true" /> {t("reco.reject")}
                              </Button>
                            </div>
                          ) : null
                        }
                      />
                    ))
                  ) : (
                    <Card className="text-sm text-ink-soft">{t("students.noRecos")}</Card>
                  )}
                </section>
              </div>

              <aside className="lg:col-span-3 space-y-4">
                <Card className="space-y-3">
                  <h3 className="font-extrabold flex items-center gap-2">
                    <NotebookPen className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("students.obsTitle")}
                  </h3>
                  <form onSubmit={addObs} className="space-y-2.5" noValidate>
                    <Textarea aria-label={t("students.obsTitle")} value={obsText} onChange={(e) => setObsText(e.target.value)} placeholder={t("students.obsPlaceholder")} error={obsError} />
                    <Button type="submit" size="sm" className="w-full" loading={busy}>
                      {t("students.obsShare")}
                    </Button>
                  </form>
                  <ul className="space-y-2 pt-2">
                    {(profile.observations || []).map((o) => (
                      <li key={o.id} className="p-3 rounded-xl bg-surface text-sm space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge tone={o.author_role === "teacher" ? "purple" : "sage"}>{t(o.author_role === "teacher" ? "auth.roleTeacher" : "auth.roleParent")}</Badge>
                          {o.created_at && <span className="text-[11px] text-ink-faint">{formatDate(o.created_at)}</span>}
                        </div>
                        <ForeignText text={o.content} className="block" />
                      </li>
                    ))}
                  </ul>
                </Card>
              </aside>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function TeacherStudentsPage() {
  return (
    <WorkspaceShell role="teacher">
      <Suspense fallback={<PageSkeleton />}>
        <TeacherStudentsInner />
      </Suspense>
    </WorkspaceShell>
  );
}
