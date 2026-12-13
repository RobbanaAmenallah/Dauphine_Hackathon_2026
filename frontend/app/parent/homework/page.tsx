"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2, Play, Printer } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ForeignText,
  PageHeader,
  ProvenanceBadge,
  RepresentationBadge,
  Segmented,
  Skeleton,
} from "@/components/ui";
import { apiFetch, downloadPdf } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

interface HomeworkItem {
  variant_id: string;
  title: string;
  child: { id: string; pseudonym: string };
  representation?: string;
  provenance?: string;
  learning_objective?: string;
  completed: boolean;
  due_date?: string | null;
}

export default function ParentHomeworkListPage() {
  const { t, formatDate } = useI18n();
  const errorText = useErrorText();
  const [items, setItems] = useState<HomeworkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<"todo" | "done" | "all">("todo");

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    apiFetch<HomeworkItem[]>("/api/assignments")
      .then(setItems)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const shown = useMemo(
    () => items.filter((h) => (filter === "all" ? true : filter === "done" ? h.completed : !h.completed)),
    [items, filter],
  );

  return (
    <WorkspaceShell role="parent">
      <div className="space-y-8">
        <PageHeader title={t("common.nav.homework")} description={t("homework.listIntro")} illustration="print" tone="sky" />
        <Segmented
          label={t("common.filter")}
          value={filter}
          onChange={setFilter}
          options={[
            { id: "todo", label: t("homework.filterTodo") },
            { id: "done", label: t("homework.filterDone") },
            { id: "all", label: t("common.all") },
          ]}
        />
        {loading ? (
          <div className="grid md:grid-cols-2 gap-4">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-48" />
            ))}
          </div>
        ) : failed ? (
          <ErrorState onRetry={load} />
        ) : shown.length === 0 ? (
          <EmptyState illustration="books" title={t("homework.emptyTitle")} description={t("homework.emptyBody")} />
        ) : (
          <div className="grid md:grid-cols-2 gap-5">
            {shown.map((hw) => (
              <Card key={hw.variant_id} className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="purple">{hw.child?.pseudonym}</Badge>
                  <RepresentationBadge rep={hw.representation} />
                  <ProvenanceBadge provenance={hw.provenance} />
                  {hw.completed && (
                    <Badge tone="success" className="ms-auto">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {t("homework.confirmed")}
                    </Badge>
                  )}
                </div>
                <div className="flex-1 space-y-1">
                  <h2 className="text-lg font-extrabold">
                    <ForeignText text={hw.title} />
                  </h2>
                  {hw.learning_objective && <ForeignText text={hw.learning_objective} className="block text-sm text-ink-soft" />}
                  {hw.due_date && <p className="text-xs font-semibold text-peach-800">{t("common.dueOn", { date: formatDate(hw.due_date) })}</p>}
                </div>
                <div className="flex flex-wrap gap-2 pt-3 border-t border-line">
                  <Link href={`/child/homework/${hw.variant_id}`}>
                    <Button size="sm">
                      <Play className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("parent.startWithChild")}
                    </Button>
                  </Link>
                  <Button size="sm" variant="outline" onClick={() => downloadPdf(hw.variant_id, "worksheet").catch((e) => toast.error(errorText(e)))}>
                    <Printer className="h-4 w-4" aria-hidden="true" /> {t("homework.pdfStudent")}
                  </Button>
                  <Link href={`/parent/homework/${hw.variant_id}`}>
                    <Button size="sm" variant="ghost">
                      {t("homework.details")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
