"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { AccommodationChips, Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, useLabels } from "@/components/ui";
import { GuideCharacter } from "@/components/math-visuals";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Child {
  id: string;
  pseudonym: string;
  grade?: string;
  age?: number;
  avatar?: string;
  preferred_language?: "fr" | "ar";
  accessibility?: { required_accommodations?: string[] };
}

export default function ParentChildrenListPage() {
  const { t } = useI18n();
  const labels = useLabels();
  const [children, setChildren] = useState<Child[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    apiFetch<Child[]>("/api/children")
      .then(setChildren)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  return (
    <WorkspaceShell role="parent">
      <div className="space-y-8">
        <PageHeader
          title={t("common.nav.children")}
          description={t("parent.childrenIntro")}
          illustration="family"
          actions={
            <Link href="/parent/onboarding">
              <Button>
                <Plus className="h-4 w-4" aria-hidden="true" /> {t("parent.addChild")}
              </Button>
            </Link>
          }
        />
        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-56" />
            ))}
          </div>
        ) : failed ? (
          <ErrorState onRetry={load} />
        ) : children.length === 0 ? (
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
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {children.map((c) => (
              <Card key={c.id} className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <span className="grid place-items-center w-16 h-16 rounded-2xl bg-brand-50 shrink-0">
                    <GuideCharacter avatar={c.avatar} size={54} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-extrabold text-lg truncate">{c.pseudonym}</h2>
                    <p className="text-sm text-ink-soft">
                      {labels.grade(c.grade)}
                      {c.age ? ` · ${t("parent.age", { count: c.age })}` : ""}
                    </p>
                  </div>
                  {c.preferred_language && <Badge tone="neutral" className="ms-auto">{t(`common.langName.${c.preferred_language}`)}</Badge>}
                </div>
                <div className="flex-1">
                  <AccommodationChips items={c.accessibility?.required_accommodations} empty={t("parent.helpfulEmpty")} />
                </div>
                <div className="flex gap-2">
                  <Link href={`/parent/children/${c.id}`} className="flex-1">
                    <Button variant="outline" className="w-full">
                      {t("parent.fullProfile")}
                    </Button>
                  </Link>
                  <Link href={`/child/assessment/${c.id}`}>
                    <Button variant="sun">
                      <Sparkles className="h-4 w-4" aria-hidden="true" /> {t("parent.adventureShort")}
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
