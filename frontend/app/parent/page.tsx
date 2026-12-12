"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Home as HomeIcon,
  MessageSquare,
  Play,
  Plus,
  Printer,
  Sparkles,
  Sprout,
} from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import {
  AccommodationChips,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ForeignText,
  MathText,
  PageSkeleton,
  ProvenanceBadge,
  RepresentationBadge,
  SectionTitle,
  Select,
  useLabels,
} from "@/components/ui";
import { GuideCharacter } from "@/components/math-visuals";
import { Owl } from "@/components/illustrations";
import { RecommendationCard, type Recommendation } from "@/components/recommendation-card";
import { apiFetch, downloadPdf } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useErrorText, useI18n } from "@/lib/i18n";

interface Child {
  id: string;
  pseudonym: string;
  grade?: string;
  avatar?: string;
}
interface HomeworkItem {
  variant_id: string;
  title: string;
  subject?: string;
  due_date?: string | null;
  child: Child;
  representation?: string;
  provenance?: string;
  learning_objective?: string;
  completed: boolean;
  created_at?: string;
}
interface Attempt {
  id: string;
  concept_id: string;
  representation: string;
  is_correct: boolean;
  assistance: string;
  created_at: string;
}
interface Profile {
  accessibility?: { required_accommodations?: string[] };
  indicators?: { kind: string; text: string }[];
  recent_attempts?: Attempt[];
  recommendations?: Recommendation[];
  observations?: { id: string; author_role: string; content: string; created_at?: string }[];
}
interface Weekly {
  summary?: string;
  suggested_action?: string | null;
  provenance?: string;
  language?: "fr" | "ar";
}

export default function ParentOverviewPage() {
  const { user } = useAuth();
  const { t, formatDate, locale } = useI18n();
  const labels = useLabels();
  const errorText = useErrorText();
  const [children, setChildren] = useState<Child[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [weekly, setWeekly] = useState<Weekly | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [kids, hw] = await Promise.all([apiFetch<Child[]>("/api/children"), apiFetch<HomeworkItem[]>("/api/assignments")]);
      setChildren(kids);
      setHomework(hw);
      setSelectedId((cur) => cur || kids[0]?.id || "");
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    (async () => {
      const [prof, wk] = await Promise.all([
        apiFetch<Profile>(`/api/children/${selectedId}/profile`).catch(() => null),
        apiFetch<Weekly>(`/api/children/${selectedId}/weekly-summary`).catch(() => null),
      ]);
      if (!cancelled) {
        setProfile(prof);
        setWeekly(wk);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Re-fetch when the language changes: indicators and summaries are produced in the interface language.
  }, [selectedId, locale]);

  const activeChild = children.find((c) => c.id === selectedId);
  const childHw = homework.filter((h) => h.child?.id === selectedId);
  const upcoming = childHw.filter((h) => !h.completed);
  const latestRec = profile?.recommendations?.[0];
  const firstName = user?.display_name?.split(/\s+/)[0] || "";

  const printSheet = (id: string) =>
    downloadPdf(id, "worksheet").catch((e) => toast.error(errorText(e)));

  return (
    <WorkspaceShell role="parent">
      {loading ? (
        <PageSkeleton />
      ) : failed ? (
        <ErrorState onRetry={load} />
      ) : (
        <div className="space-y-8">
          {/* Greeting */}
          <section className="relative overflow-hidden rounded-[2rem] bg-white border border-line p-6 sm:p-8 flex flex-wrap items-center gap-6">
            <div className="absolute -top-16 -end-16 w-64 h-64 rounded-full bg-brand-50 decor" aria-hidden="true" />
            <Owl size={96} mood="welcome" className="relative shrink-0 decor" />
            <div className="relative flex-1 min-w-[220px] space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">{t("parent.greeting", { name: firstName })}</h1>
              <p className="text-lg text-brand-700 font-semibold">{t("parent.greetingSub")}</p>
            </div>
            <div className="relative flex flex-wrap items-end gap-3">
              {children.length > 1 && (
                <div className="min-w-[180px]">
                  <Select label={t("parent.chooseChild")} value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
                    {children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.pseudonym}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <Link href="/parent/onboarding">
                <Button variant="outline">
                  <Plus className="h-4 w-4" aria-hidden="true" /> {t("parent.addChild")}
                </Button>
              </Link>
            </div>
          </section>

          {children.length === 0 ? (
            <EmptyState
              illustration="family"
              title={t("parent.emptyTitle")}
              description={t("parent.emptyBody")}
              action={
                <Link href="/parent/onboarding">
                  <Button size="lg">{t("parent.emptyCta")}</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-8">
                {/* Priorities: today's homework */}
                <section className="space-y-4" aria-labelledby="todo-title">
                  <SectionTitle
                    icon={<CalendarCheck className="h-5 w-5" />}
                    action={
                      <Link href="/parent/homework" className="text-sm font-bold text-brand-700 hover:underline inline-flex items-center gap-1">
                        {t("common.seeAll")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                      </Link>
                    }
                  >
                    <span id="todo-title">{t("parent.todoTitle", { name: activeChild?.pseudonym || "" })}</span>
                  </SectionTitle>

                  {upcoming.length === 0 ? (
                    <Card className="bg-mint-50 border-mint-200 flex flex-wrap items-center gap-4">
                      <Sprout className="h-8 w-8 text-mint-700 shrink-0" aria-hidden="true" />
                      <div className="flex-1 min-w-[200px]">
                        <p className="font-bold text-ink">{t("parent.noHomeworkTitle")}</p>
                        <p className="text-sm text-ink-soft">{t("parent.noHomeworkBody")}</p>
                      </div>
                      <Link href="/parent/library">
                        <Button variant="secondary" size="sm">
                          <BookOpen className="h-4 w-4" aria-hidden="true" /> {t("common.nav.library")}
                        </Button>
                      </Link>
                    </Card>
                  ) : (
                    <div className="grid gap-4">
                      {upcoming.slice(0, 3).map((hw) => (
                        <Card key={hw.variant_id} className="space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone="purple">{labels.subject(hw.subject)}</Badge>
                                <RepresentationBadge rep={hw.representation} />
                                <ProvenanceBadge provenance={hw.provenance} />
                              </div>
                              <h3 className="text-lg font-extrabold">
                                <ForeignText text={hw.title} />
                              </h3>
                              {hw.learning_objective && (
                                <p className="text-sm text-ink-soft">
                                  {t("parent.objective")} <MathText text={hw.learning_objective} />
                                </p>
                              )}
                            </div>
                            {hw.due_date && <Badge tone="peach">{t("common.dueOn", { date: formatDate(hw.due_date) })}</Badge>}
                          </div>
                          <div className="flex flex-wrap gap-2.5">
                            <Link href={`/child/homework/${hw.variant_id}`}>
                              <Button>
                                <Play className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("parent.startWithChild")}
                              </Button>
                            </Link>
                            <Button variant="outline" onClick={() => printSheet(hw.variant_id)}>
                              <Printer className="h-4 w-4" aria-hidden="true" /> {t("parent.printSheet")}
                            </Button>
                            <Link href={`/parent/homework/${hw.variant_id}`}>
                              <Button variant="ghost">
                                {t("parent.recordResult")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                              </Button>
                            </Link>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </section>

                {/* Latest adaptation suggestion */}
                {latestRec && (
                  <section className="space-y-3">
                    <SectionTitle icon={<Sparkles className="h-5 w-5" />}>{t("parent.nextStepTitle")}</SectionTitle>
                    <RecommendationCard rec={latestRec} />
                  </section>
                )}

                {/* Progress timeline (observations, never scores) */}
                <section className="space-y-4">
                  <SectionTitle
                    icon={<Sprout className="h-5 w-5" />}
                    action={
                      <Link href="/parent/progress" className="text-sm font-bold text-brand-700 hover:underline inline-flex items-center gap-1">
                        {t("common.nav.progress")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                      </Link>
                    }
                  >
                    {t("parent.timelineTitle")}
                  </SectionTitle>
                  {profile?.recent_attempts?.length ? (
                    <Card>
                      <ol className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:start-[11px] before:w-0.5 before:bg-line">
                        {profile.recent_attempts.slice(0, 5).map((a) => (
                          <li key={a.id} className="relative ps-9">
                            <span
                              className={`absolute start-0 top-1 w-6 h-6 rounded-full border-4 border-white ${
                                a.is_correct ? "bg-mint-500" : "bg-sun-500"
                              }`}
                              aria-hidden="true"
                            />
                            <p className="font-bold text-ink">
                              {labels.concept(a.concept_id)}{" "}
                              <span className="font-normal text-ink-soft">· {labels.rep(a.representation)}</span>
                            </p>
                            <p className="text-sm text-ink-soft">
                              {a.is_correct ? t("parent.attemptFound") : t("parent.attemptExploring")} · {labels.assist(a.assistance)}
                            </p>
                            <p className="text-xs text-ink-faint">{formatDate(a.created_at)}</p>
                          </li>
                        ))}
                      </ol>
                    </Card>
                  ) : (
                    <Card className="text-sm text-ink-soft">{t("parent.timelineEmpty")}</Card>
                  )}
                  {(profile?.indicators?.length ?? 0) > 0 && (
                    <ul className="grid sm:grid-cols-2 gap-3">
                      {profile!.indicators!.slice(0, 4).map((ind, i) => (
                        <li key={i} className="rounded-2xl bg-white border border-line p-4 text-sm text-ink">
                          {ind.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              <aside className="lg:col-span-4 space-y-6">
                {activeChild && (
                  <Card className="space-y-5">
                    <div className="flex items-center gap-3">
                      <span className="grid place-items-center w-16 h-16 rounded-2xl bg-brand-50">
                        <GuideCharacter avatar={activeChild.avatar} size={52} />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-extrabold text-lg truncate">{activeChild.pseudonym}</h2>
                        <p className="text-sm text-ink-soft">{labels.grade(activeChild.grade)}</p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-bold text-ink">{t("parent.helpfulTitle")}</p>
                      <AccommodationChips items={profile?.accessibility?.required_accommodations} empty={t("parent.helpfulEmpty")} />
                    </div>
                    <div className="grid gap-2">
                      <Link href={`/child/assessment/${activeChild.id}`}>
                        <Button variant="sun" className="w-full">
                          <Sparkles className="h-4 w-4" aria-hidden="true" /> {t("parent.launchAdventure")}
                        </Button>
                      </Link>
                      <Link href={`/parent/children/${activeChild.id}`}>
                        <Button variant="outline" className="w-full">
                          {t("parent.profileAndCode")}
                        </Button>
                      </Link>
                    </div>
                  </Card>
                )}

                {weekly?.summary && (
                  <Card className="space-y-3 bg-mint-50 border-mint-200">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-extrabold flex items-center gap-2">
                        <HomeIcon className="h-5 w-5 text-mint-700" aria-hidden="true" /> {t("parent.homeIdeasTitle")}
                      </h2>
                      <ProvenanceBadge provenance={weekly.provenance} />
                    </div>
                    <ForeignText text={weekly.summary} lang={weekly.language} className="block text-sm text-ink leading-relaxed" />
                    {weekly.suggested_action && (
                      <p className="text-sm bg-white rounded-xl p-3 border border-mint-200">
                        <strong>{t("parent.homeIdea")}</strong>{" "}
                        <ForeignText text={weekly.suggested_action} lang={weekly.language} />
                      </p>
                    )}
                  </Card>
                )}

                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-extrabold flex items-center gap-2">
                      <MessageSquare className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("parent.teacherTitle")}
                    </h2>
                    <Link href="/parent/messages" className="text-sm font-bold text-brand-700 hover:underline">
                      {t("common.nav.messages")}
                    </Link>
                  </div>
                  {profile?.observations?.length ? (
                    <ul className="space-y-2.5">
                      {profile.observations.slice(0, 3).map((o) => (
                        <li key={o.id} className="p-3 rounded-xl bg-surface text-sm space-y-1">
                          <Badge tone={o.author_role === "teacher" ? "purple" : "sage"}>
                            {t(o.author_role === "teacher" ? "auth.roleTeacher" : "auth.roleParent")}
                          </Badge>
                          <ForeignText text={o.content} className="block text-ink leading-relaxed" />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink-soft">{t("parent.teacherEmpty")}</p>
                  )}
                </Card>
              </aside>
            </div>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
