"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Check,
  Compass,
  Leaf,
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
import { Illustration } from "@/components/illustrations";
import { WelcomeBanner } from "@/components/scenery";
import { SubjectIcon, subjectTheme } from "@/components/subjects";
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
          {/* Greeting: illustrated, warm, with the next clear action */}
          <WelcomeBanner
            tone="peach"
            eyebrow={t("design.parentEyebrow")}
            title={t("parent.greeting", { name: firstName })}
            subtitle={<span className="font-semibold text-brand-800">{t("parent.greetingSub")}</span>}
            message={t("design.parentBubble")}
            mood="happy"
            actions={
              <>
                {activeChild && (
                  <Link href={`/child/assessment/${activeChild.id}`}>
                    <Button size="lg">
                      <Sparkles className="h-5 w-5" aria-hidden="true" /> {t("parent.launchAdventure")}
                    </Button>
                  </Link>
                )}
                <Link href="/parent/onboarding">
                  <Button size="lg" variant="outline">
                    <Plus className="h-4 w-4" aria-hidden="true" /> {t("parent.addChild")}
                  </Button>
                </Link>
              </>
            }
            side={
              activeChild ? (
                <div className="hidden sm:flex flex-col items-center gap-2 rounded-3xl bg-white/85 shadow-soft px-4 py-3 min-w-[150px]">
                  <span className="grid place-items-center w-16 h-16 rounded-full bg-bg-lavender ring-4 ring-sun-300">
                    <GuideCharacter avatar={activeChild.avatar} size={50} />
                  </span>
                  <p className="font-extrabold text-ink">{activeChild.pseudonym}</p>
                  {children.length > 1 && (
                    <div className="w-full">
                      <Select label={t("parent.chooseChild")} value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
                        {children.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.pseudonym}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </div>
              ) : undefined
            }
          />
          {children.length > 1 && (
            <div className="sm:hidden">
              <Select label={t("parent.chooseChild")} value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
                {children.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.pseudonym}
                  </option>
                ))}
              </Select>
            </div>
          )}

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
              <div className="lg:col-span-8 space-y-6">
                {/* Today's homework — soft sky surface */}
                <Card tone="sky" as="section" className="space-y-4 p-5 sm:p-6" aria-labelledby="todo-title">
                  <SectionTitle
                    icon={<CalendarCheck className="text-sky-700" />}
                    action={
                      <Link href="/parent/homework" className="text-sm font-bold text-sky-800 hover:underline inline-flex items-center gap-1">
                        {t("common.seeAll")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                      </Link>
                    }
                  >
                    <span id="todo-title">{t("parent.todoTitle", { name: activeChild?.pseudonym || "" })}</span>
                  </SectionTitle>

                  {upcoming.length === 0 ? (
                    <div className="rounded-3xl bg-white/80 p-5 flex flex-wrap items-center gap-4">
                      <Illustration name="done" className="decor w-24 h-20 shrink-0" />
                      <div className="flex-1 min-w-[200px]">
                        <p className="font-bold text-ink">{t("parent.noHomeworkTitle")}</p>
                        <p className="text-sm text-ink-soft">{t("parent.noHomeworkBody")}</p>
                      </div>
                      <Link href="/parent/library">
                        <Button variant="secondary" size="sm">
                          <BookOpen className="h-4 w-4" aria-hidden="true" /> {t("common.nav.library")}
                        </Button>
                      </Link>
                    </div>
                  ) : (
                    <ul className="grid gap-3.5">
                      {upcoming.slice(0, 3).map((hw) => (
                        <li
                          key={hw.variant_id}
                          className="relative rounded-3xl bg-white border border-white shadow-soft p-4 sm:p-5 space-y-4 overflow-hidden transition-transform motion-safe:hover:-translate-y-0.5"
                        >
                          <span className="absolute inset-y-0 start-0 w-2" style={{ background: subjectTheme(hw.subject).stripe }} aria-hidden="true" />
                          <div className="flex flex-wrap items-start gap-3.5">
                            <SubjectIcon subject={hw.subject} />
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone="sky">{labels.subject(hw.subject)}</Badge>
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
                          <div className="flex flex-wrap gap-2.5 ps-1">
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
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                {/* Latest adaptation suggestion — warm yellow surface */}
                {latestRec && (
                  <Card tone="yellow" as="section" className="space-y-3 p-5 sm:p-6">
                    <SectionTitle icon={<Sparkles className="text-sun-700" />}>{t("parent.nextStepTitle")}</SectionTitle>
                    <RecommendationCard rec={latestRec} />
                  </Card>
                )}

                {/* Learning path (real recorded attempts, never scores) — mint surface */}
                <Card tone="mint" as="section" className="space-y-4 p-5 sm:p-6">
                  <SectionTitle
                    icon={<Sprout className="text-mint-700" />}
                    action={
                      <Link href="/parent/progress" className="text-sm font-bold text-mint-800 hover:underline inline-flex items-center gap-1">
                        {t("common.nav.progress")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                      </Link>
                    }
                  >
                    {t("parent.timelineTitle")}
                  </SectionTitle>
                  {profile?.recent_attempts?.length ? (
                    <div className="rounded-3xl bg-white/85 p-5">
                      <ol className="relative space-y-5 before:absolute before:top-3 before:bottom-3 before:start-[15px] before:w-1 before:rounded-full before:bg-[repeating-linear-gradient(180deg,#80D4B2_0_8px,transparent_8px_14px)]">
                        {profile.recent_attempts.slice(0, 5).map((a) => (
                          <li key={a.id} className="relative ps-11">
                            <span
                              className={`absolute start-0 top-0.5 grid place-items-center w-8 h-8 rounded-full border-[3px] border-white shadow-soft ${
                                a.is_correct ? "bg-mint-500 text-white" : "bg-sun-300 text-ink"
                              }`}
                              aria-hidden="true"
                            >
                              {a.is_correct ? <Check className="h-4 w-4" /> : <Compass className="h-4 w-4" />}
                            </span>
                            <p className="font-bold text-ink">
                              {labels.concept(a.concept_id)} <span className="font-normal text-ink-soft">· {labels.rep(a.representation)}</span>
                            </p>
                            <p className="text-sm text-ink-soft">
                              {a.is_correct ? t("parent.attemptFound") : t("parent.attemptExploring")} · {labels.assist(a.assistance)}
                            </p>
                            <p className="text-xs text-ink-faint">{formatDate(a.created_at)}</p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : (
                    <div className="rounded-3xl bg-white/80 p-5 flex items-center gap-4">
                      <Illustration name="progress" className="decor w-20 h-16 shrink-0" />
                      <p className="text-sm text-ink-soft">{t("parent.timelineEmpty")}</p>
                    </div>
                  )}
                  {(profile?.indicators?.length ?? 0) > 0 && (
                    <ul className="grid sm:grid-cols-2 gap-3">
                      {profile!.indicators!.slice(0, 4).map((ind, i) => (
                        <li key={i} className="rounded-2xl bg-white/85 border border-mint-200 p-4 text-sm text-ink flex gap-2.5">
                          <Leaf className="h-4 w-4 text-mint-700 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{ind.text}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>

              <aside className="lg:col-span-4 space-y-6">
                {activeChild && (
                  <Card tone="lavender" className="relative overflow-hidden space-y-5">
                    <span className="decor pointer-events-none absolute -top-10 -end-10 w-32 h-32 rounded-full bg-candy-100" aria-hidden="true" />
                    <div className="relative flex items-center gap-3">
                      <span className="grid place-items-center w-16 h-16 rounded-2xl bg-white shadow-soft">
                        <GuideCharacter avatar={activeChild.avatar} size={52} />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-extrabold text-lg truncate">{activeChild.pseudonym}</h2>
                        <p className="text-sm text-ink-soft">{labels.grade(activeChild.grade)}</p>
                      </div>
                    </div>
                    <div className="relative space-y-2 rounded-2xl bg-white/80 p-3.5">
                      <p className="text-sm font-bold text-ink">{t("parent.helpfulTitle")}</p>
                      <AccommodationChips items={profile?.accessibility?.required_accommodations} empty={t("parent.helpfulEmpty")} />
                    </div>
                    <div className="relative grid gap-2">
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
                  <Card tone="yellow" className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-extrabold flex items-center gap-2">
                        <span className="grid place-items-center w-8 h-8 rounded-xl bg-white shadow-soft">
                          <HomeIcon className="h-[18px] w-[18px] text-sun-700" aria-hidden="true" />
                        </span>
                        {t("parent.homeIdeasTitle")}
                      </h2>
                      <ProvenanceBadge provenance={weekly.provenance} />
                    </div>
                    <ForeignText text={weekly.summary} lang={weekly.language} className="block text-sm text-ink leading-relaxed" />
                    {weekly.suggested_action && (
                      <p className="text-sm bg-white rounded-2xl p-3 border border-sun-200">
                        <strong>{t("parent.homeIdea")}</strong> <ForeignText text={weekly.suggested_action} lang={weekly.language} />
                      </p>
                    )}
                  </Card>
                )}

                <Card tone="pink" className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-extrabold flex items-center gap-2">
                      <span className="grid place-items-center w-8 h-8 rounded-xl bg-white shadow-soft">
                        <MessageSquare className="h-[18px] w-[18px] text-candy-700" aria-hidden="true" />
                      </span>
                      {t("parent.teacherTitle")}
                    </h2>
                    <Link href="/parent/messages" className="text-sm font-bold text-candy-800 hover:underline">
                      {t("common.nav.messages")}
                    </Link>
                  </div>
                  {profile?.observations?.length ? (
                    <ul className="space-y-2.5">
                      {profile.observations.slice(0, 3).map((o) => (
                        <li key={o.id} className="p-3 rounded-2xl bg-white text-sm space-y-1">
                          <Badge tone={o.author_role === "teacher" ? "purple" : "sage"}>
                            {t(o.author_role === "teacher" ? "auth.roleTeacher" : "auth.roleParent")}
                          </Badge>
                          <ForeignText text={o.content} className="block text-ink leading-relaxed" />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="flex items-center gap-3 rounded-2xl bg-white/80 p-3">
                      <Illustration name="envelope" className="decor w-16 h-14 shrink-0" />
                      <p className="text-sm text-ink-soft">{t("parent.teacherEmpty")}</p>
                    </div>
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
