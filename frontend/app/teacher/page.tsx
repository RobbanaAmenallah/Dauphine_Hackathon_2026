"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, ClipboardCheck, FilePlus2, FileText, GraduationCap, Layers, Users } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Button, Card, EmptyState, ErrorState, ForeignText, PageSkeleton, SectionTitle, StatCard, StatusBadge, useLabels } from "@/components/ui";
import { AdaptiveLoop } from "@/components/adaptive-loop";
import { WelcomeBanner } from "@/components/scenery";
import { SubjectIcon, subjectTheme } from "@/components/subjects";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

interface Analytics {
  students_count: number;
  assignments_count: number;
  adaptations_total: number;
  adaptations_published?: number;
  pending_reviews: number;
  by_concept: { concept_id: string; attempts: number; independent: number; assisted: number; unsuccessful: number }[];
}
interface Room {
  id: string;
  name: string;
  grade?: string;
  subject?: string;
  student_count?: number;
}
interface Assignment {
  id: string;
  title: string;
  subject?: string;
  status: string;
  due_date?: string | null;
  variants?: { id: string; status: string }[];
}

export default function TeacherOverviewPage() {
  const { user } = useAuth();
  const { t, dir, formatDate, locale } = useI18n();
  const labels = useLabels();
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [an, rm, asg] = await Promise.all([
        apiFetch<Analytics>("/api/analytics/teacher"),
        apiFetch<Room[]>("/api/classrooms"),
        apiFetch<Assignment[]>("/api/assignments"),
      ]);
      setAnalytics(an);
      setRooms(rm);
      setAssignments(asg);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, locale]);

  const toReview = assignments.filter((a) => (a.variants || []).some((v) => ["ready", "requires_review"].includes(v.status)));
  const chartData = (analytics?.by_concept || []).map((c) => ({ ...c, label: labels.concept(c.concept_id) }));
  const firstName = user?.display_name || "";

  return (
    <WorkspaceShell role="teacher">
      {loading ? (
        <PageSkeleton />
      ) : failed ? (
        <ErrorState onRetry={load} />
      ) : (
        <div className="space-y-8">
          <WelcomeBanner
            tone="violet"
            eyebrow={t("design.teacherEyebrow")}
            title={t("teacher.greeting", { name: firstName })}
            subtitle={t("teacher.greetingSub")}
            mood="explaining"
            message={t("design.teacherBubble")}
            actions={
              <>
                <Link href="/teacher/assignments/new">
                  <Button size="lg" variant="sun">
                    <FilePlus2 className="h-5 w-5" aria-hidden="true" /> {t("teacher.newHomework")}
                  </Button>
                </Link>
                <Link href="/teacher/classes">
                  <Button size="lg" className="bg-white text-brand-800 hover:bg-bg-lavender">
                    <GraduationCap className="h-5 w-5" aria-hidden="true" /> {t("common.nav.classes")}
                  </Button>
                </Link>
              </>
            }
          />

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label={t("teacher.statStudents")} value={analytics?.students_count ?? 0} tone="sky" icon={<Users className="h-5 w-5" />} />
            <StatCard label={t("teacher.statHomework")} value={analytics?.assignments_count ?? 0} tone="purple" icon={<FileText className="h-5 w-5" />} />
            <StatCard label={t("teacher.statPublished")} value={analytics?.adaptations_published ?? 0} tone="mint" icon={<Layers className="h-5 w-5" />} />
            <StatCard label={t("teacher.statPending")} value={analytics?.pending_reviews ?? 0} tone="sun" icon={<ClipboardCheck className="h-5 w-5" />} />
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              {toReview.length > 0 && (
                <Card tone="yellow" className="space-y-3">
                  <SectionTitle icon={<ClipboardCheck className="text-sun-700" />}>{t("teacher.toReviewTitle")}</SectionTitle>
                  <ul className="space-y-2">
                    {toReview.slice(0, 3).map((a) => (
                      <li key={a.id}>
                        <Link href={`/teacher/assignments/${a.id}`} className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-sun-200 px-4 py-3 hover:border-sun-500 shadow-soft">
                          <ForeignText text={a.title} className="font-bold" />
                          <span className="text-sm font-semibold text-brand-700 inline-flex items-center gap-1">
                            {t("teacher.review")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              <Card className="space-y-4">
                <SectionTitle
                  icon={<FileText className="text-brand-700" />}
                  action={
                    <Link href="/teacher/assignments" className="text-sm font-bold text-brand-700 hover:underline">
                      {t("common.seeAll")}
                    </Link>
                  }
                >
                  {t("teacher.recentHomework")}
                </SectionTitle>
                {assignments.length === 0 ? (
                  <EmptyState
                    illustration="upload"
                    title={t("teacher.noHomeworkTitle")}
                    description={t("teacher.noHomeworkBody")}
                    action={
                      <Link href="/teacher/assignments/new">
                        <Button>{t("teacher.newHomework")}</Button>
                      </Link>
                    }
                  />
                ) : (
                  <ul className="divide-y divide-line">
                    {assignments.slice(0, 5).map((a) => (
                      <li key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex items-center gap-3">
                          <SubjectIcon subject={a.subject} size="sm" />
                          <div className="min-w-0">
                          <ForeignText text={a.title} className="block font-bold" />
                          <p className="text-sm text-ink-soft">
                            {labels.subject(a.subject)} · {t("teacher.versionsCount", { count: a.variants?.length || 0 })}
                            {a.due_date ? ` · ${t("common.dueOn", { date: formatDate(a.due_date) })}` : ""}
                          </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={a.status} />
                          <Link href={`/teacher/assignments/${a.id}`}>
                            <Button variant="outline" size="sm">
                              {t("teacher.compare")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                            </Button>
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {chartData.length > 0 && (
                <Card className="space-y-3">
                  <h2 className="text-lg font-extrabold">{t("teacher.byConceptTitle")}</h2>
                  <p className="text-sm text-ink-soft">{t("teacher.byConceptIntro")}</p>
                  <div className="h-64 w-full" role="img" aria-label={t("teacher.byConceptTitle")}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E3F0" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} reversed={dir === "rtl"} />
                        <YAxis allowDecimals={false} orientation={dir === "rtl" ? "right" : "left"} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="independent" name={t("progress.legendIndependent")} fill="#16794D" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="assisted" name={t("progress.legendAssisted")} fill="#FFD66B" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="unsuccessful" name={t("progress.legendExploring")} fill="#6941C6" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              )}
            </div>

            <aside className="lg:col-span-5 space-y-6">
              <Card tone="sky" className="space-y-3">
                <SectionTitle
                  icon={<GraduationCap className="text-sky-700" />}
                  action={
                    <Link href="/teacher/classes" className="text-sm font-bold text-brand-700 hover:underline">
                      {t("teacher.manage")}
                    </Link>
                  }
                >
                  {t("common.nav.classes")}
                </SectionTitle>
                {rooms.length === 0 ? (
                  <p className="text-sm text-ink-soft">{t("teacher.noClasses")}</p>
                ) : (
                  rooms.map((r) => (
                    <div key={r.id} className="relative overflow-hidden p-4 rounded-2xl bg-white shadow-soft flex items-center justify-between gap-3">
                      <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: `linear-gradient(90deg, ${subjectTheme(r.subject).cover[0]}, ${subjectTheme(r.subject).cover[1]})` }} aria-hidden="true" />
                      <SubjectIcon subject={r.subject} />
                      <div className="min-w-0 flex-1">
                        <ForeignText text={r.name} className="block font-bold" />
                        <p className="text-sm text-ink-soft">
                          {labels.grade(r.grade)} · {labels.subject(r.subject)}
                        </p>
                      </div>
                      <Badge tone="sky">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" /> {t("common.studentCount", { count: r.student_count || 0 })}
                      </Badge>
                    </div>
                  ))
                )}
              </Card>
              <Card tone="mint" className="space-y-3">
                <h2 className="font-extrabold">{t("teacher.loopTitle")}</h2>
                <p className="text-sm text-ink-soft">{t("teacher.loopIntro")}</p>
                <AdaptiveLoop compact />
              </Card>
            </aside>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
