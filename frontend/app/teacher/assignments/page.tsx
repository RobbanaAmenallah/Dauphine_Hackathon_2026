"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, FilePlus2, Search } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Button, EmptyState, ErrorState, ForeignText, PageHeader, PageSkeleton, ProvenanceBadge, Segmented, StatusBadge, useLabels } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Assignment {
  id: string;
  title: string;
  subject?: string;
  status: string;
  due_date?: string | null;
  extraction_provenance?: string | null;
  variants?: { id: string; status: string }[];
}
type Filter = "all" | "review" | "published";

export default function TeacherAssignmentsPage() {
  const { t, formatDate } = useI18n();
  const labels = useLabels();
  const [list, setList] = useState<Assignment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const load = useCallback(() => {
    setFailed(false);
    apiFetch<Assignment[]>("/api/assignments")
      .then(setList)
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list || []).filter((a) => {
      if (q && !a.title.toLowerCase().includes(q)) return false;
      if (filter === "published") return a.status === "published";
      if (filter === "review") return a.status !== "published";
      return true;
    });
  }, [list, filter, query]);

  const newBtn = (
    <Link href="/teacher/assignments/new">
      <Button size="lg">
        <FilePlus2 className="h-5 w-5" aria-hidden="true" /> {t("teacher.newHomework")}
      </Button>
    </Link>
  );

  return (
    <WorkspaceShell role="teacher">
      <div className="space-y-6">
        <PageHeader title={t("common.nav.homework")} description={t("assign.listIntro")} illustration="upload" actions={newBtn} />
        {failed ? (
          <ErrorState onRetry={load} />
        ) : !list ? (
          <PageSkeleton />
        ) : list.length === 0 ? (
          <EmptyState illustration="upload" title={t("teacher.noHomeworkTitle")} description={t("teacher.noHomeworkBody")} action={newBtn} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <label className="relative flex-1 min-w-[220px] max-w-md">
                <span className="sr-only">{t("common.search")}</span>
                <Search className="absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-ink-faint" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("assign.searchPlaceholder")}
                  className="w-full rounded-xl border border-line-strong bg-white ps-9 pe-3 py-2.5 text-sm focus:border-brand-500 focus:ring-4 focus:ring-brand-100 outline-none"
                />
              </label>
              <Segmented
                label={t("assign.filterAria")}
                value={filter}
                onChange={setFilter}
                options={[
                  { id: "all", label: t("homework.filterAll") },
                  { id: "review", label: t("assign.filterReview") },
                  { id: "published", label: t("common.status.published") },
                ]}
              />
            </div>
            {shown.length === 0 ? (
              <EmptyState illustration="search" title={t("library.emptyTitle")} description={t("library.emptyBody")} />
            ) : (
              <div className="overflow-x-auto rounded-3xl border border-line bg-white shadow-soft">
                <table className="w-full text-sm">
                  <caption className="sr-only">{t("common.nav.homework")}</caption>
                  <thead className="bg-surface text-ink-soft">
                    <tr>
                      <th scope="col" className="text-start font-semibold px-5 py-3">{t("assign.title")}</th>
                      <th scope="col" className="text-start font-semibold px-4 py-3 hidden md:table-cell">{t("assign.colSubject")}</th>
                      <th scope="col" className="text-start font-semibold px-4 py-3">{t("assign.colVersions")}</th>
                      <th scope="col" className="text-start font-semibold px-4 py-3 hidden sm:table-cell">{t("assign.dueDate")}</th>
                      <th scope="col" className="text-start font-semibold px-4 py-3">{t("assign.colStatus")}</th>
                      <th scope="col" className="px-4 py-3">
                        <span className="sr-only">{t("assign.colActions")}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {shown.map((a) => {
                      const approved = (a.variants || []).filter((v) => ["approved", "published"].includes(v.status)).length;
                      return (
                        <tr key={a.id} className="hover:bg-brand-50/40">
                          <td className="px-5 py-4">
                            <ForeignText text={a.title} className="block font-bold" />
                            <ProvenanceBadge provenance={a.extraction_provenance} />
                          </td>
                          <td className="px-4 py-4 hidden md:table-cell">{labels.subject(a.subject)}</td>
                          <td className="px-4 py-4 whitespace-nowrap">
                            {t("assign.approvedOf", { count: approved, total: a.variants?.length || 0 })}
                          </td>
                          <td className="px-4 py-4 hidden sm:table-cell whitespace-nowrap">{a.due_date ? formatDate(a.due_date) : "—"}</td>
                          <td className="px-4 py-4">
                            <StatusBadge status={a.status} />
                          </td>
                          <td className="px-4 py-4 text-end">
                            <Link href={`/teacher/assignments/${a.id}`}>
                              <Button variant="outline" size="sm">
                                {t("teacher.compare")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                              </Button>
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
