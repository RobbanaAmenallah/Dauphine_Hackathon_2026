"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Child { child_id: string; pseudonym: string; age?: number; grade?: string; scopes: string[]; pending_signoff: number; controls: { adaptation_paused: boolean } | null }

export default function ProHome() {
  const { t } = useI18n();
  const [children, setChildren] = useState<Child[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try { setChildren((await apiFetch<{ children: Child[] }>("/api/pro/children")).children); setFailed(false); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <WorkspaceShell role="professional">
      <PageHeader title={t("pro.title")} description={t("pro.subtitle")} />
      {failed ? <ErrorState title={t("pro.error")} onRetry={() => void load()} /> : !children ? <PageSkeleton /> : children.length === 0 ? (
        <EmptyState title={t("pro.noChildren")} description={t("pro.subtitle")} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" aria-label={t("pro.children")}>
          {children.map((c) => (
            <li key={c.child_id}>
              <Card className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold">{c.pseudonym}</h2>
                    <p className="text-sm text-ink-soft">{c.age ? `${c.age} ${t("pro.age")} · ` : ""}{c.grade}</p>
                  </div>
                  {c.pending_signoff > 0 && <Badge tone="warm">{c.pending_signoff} {t("pro.pending")}</Badge>}
                </div>
                <p className="text-xs text-ink-soft">{t("pro.scopes")} : {c.scopes.map((s) => t(`pro.scope_${s}`)).join(", ")}</p>
                <Link href={`/pro/children/${c.child_id}`}>
                  <Button variant="secondary">{t("pro.open")} <ArrowRight className="size-4 rtl-flip" aria-hidden /></Button>
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </WorkspaceShell>
  );
}
