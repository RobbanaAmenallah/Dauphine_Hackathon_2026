"use client";

import React from "react";
import { Lightbulb, UserCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Badge, Card, ForeignText, ProvenanceBadge, RepresentationBadge, StatusBadge, useLabels } from "./ui";

export interface Recommendation {
  id?: string;
  action: string;
  target_concept_id?: string | null;
  representation?: string | null;
  explanation?: string | null;
  requires_teacher_review?: boolean;
  status?: string;
  provenance?: string | null;
  language?: "fr" | "ar" | null;
  created_at?: string;
  supporting_observations?: { text?: string; kind?: string }[];
}

/**
 * Shows an adaptation suggestion. The action title is translated from its code in the
 * interface language; the free-text explanation is shown in the language it was produced in,
 * with a visible label when that differs from the interface language (never silently mixed).
 */
export function RecommendationCard({
  rec,
  footer,
  compact,
}: {
  rec: Recommendation;
  footer?: React.ReactNode;
  compact?: boolean;
}) {
  const { t, locale, formatDate } = useI18n();
  const labels = useLabels();
  const otherLang = rec.language && rec.language !== locale ? rec.language : null;
  return (
    <Card className={compact ? "p-4 space-y-2.5" : "space-y-3 border-sun-200 bg-sun-50/60"}>
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid place-items-center w-10 h-10 rounded-xl bg-sun-100 text-sun-800 shrink-0">
          <Lightbulb className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-bold text-sun-800">{t("reco.eyebrow")}</p>
          <p className="font-extrabold text-ink">{labels.action(rec.action)}</p>
          <div className="flex flex-wrap gap-1.5">
            {rec.target_concept_id && <Badge tone="purple">{labels.concept(rec.target_concept_id)}</Badge>}
            <RepresentationBadge rep={rec.representation} />
            {rec.status && rec.status !== "proposed" && <StatusBadge status={rec.status} />}
            <ProvenanceBadge provenance={rec.provenance} />
          </div>
        </div>
        {rec.created_at && !compact && <span className="text-xs text-ink-faint">{formatDate(rec.created_at)}</span>}
      </div>
      {rec.explanation && (
        <div className="space-y-1">
          {otherLang && <p className="text-[11px] font-semibold text-ink-faint">{t("common.originalLanguage", { lang: t(`common.langName.${otherLang}`) })}</p>}
          <ForeignText text={rec.explanation} lang={rec.language || locale} className="text-sm text-ink-soft leading-relaxed block" />
        </div>
      )}
      {!compact && (rec.supporting_observations?.length ?? 0) > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-ink-soft">{t("reco.why")}</summary>
          <ul className="mt-2 space-y-1 ps-5 list-disc text-ink-soft">
            {rec.supporting_observations!.filter((o) => o.text).map((o, i) => (
              <li key={i}>
                <ForeignText text={o.text} lang={rec.language || locale} />
              </li>
            ))}
          </ul>
        </details>
      )}
      {rec.requires_teacher_review && (
        <p className="flex items-center gap-2 text-xs font-semibold text-sky-800 bg-sky-50 rounded-xl px-3 py-2">
          <UserCheck className="h-4 w-4" aria-hidden="true" /> {t("reco.teacherReview")}
        </p>
      )}
      {footer}
    </Card>
  );
}
