"use client";

/** Teacher view of the parent-authorised educational summary (never medical or family data). */
import React, { useEffect, useState } from "react";
import { Download, GraduationCap } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { API_BASE, apiFetch, authHeaders } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Bi = { fr: string; ar: string };
interface Summary {
  shared: boolean;
  strengths?: { code: string; text: Bi }[];
  objectives?: { code: string; text: Bi }[];
  helpful_accommodations?: { code: string; text: Bi; source: string }[];
  school_recommendations?: { code: string; text: Bi; evidence_text: Bi }[];
  reports?: { id: string; version_label: string; language: string }[];
}

export function TeacherAssessmentSummary({ childId }: { childId: string }) {
  const { t, locale } = useI18n();
  const [s, setS] = useState<Summary | null>(null);
  useEffect(() => {
    let alive = true;
    apiFetch<Summary>(`/api/initial-assessment/children/${childId}/teacher-summary`)
      .then((r) => alive && setS(r))
      .catch(() => alive && setS({ shared: false }));
    return () => {
      alive = false;
    };
  }, [childId]);
  if (!s || !s.shared) return null;
  const L = (b: Bi) => b[locale] || b.fr;
  const download = async (id: string, label: string) => {
    const res = await fetch(`${API_BASE}/api/initial-assessment/reports/${id}/pdf`, { headers: authHeaders() });
    if (!res.ok) return;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `${label}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Card tone="mint" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-extrabold flex items-center gap-2"><GraduationCap className="h-5 w-5 text-brand-600" aria-hidden="true" /> {t("results.teacherView")}</h3>
        <Badge tone="sage">{t("results.sharedByParent")}</Badge>
      </div>
      <div className="grid md:grid-cols-2 gap-3 text-sm">
        {[["results.strengths", s.strengths], ["results.objectives", s.objectives], ["results.helpful", s.helpful_accommodations], ["results.school", s.school_recommendations]].map(([k, items]) =>
          Array.isArray(items) && items.length ? (
            <div key={String(k)} className="rounded-2xl bg-white/85 p-3">
              <p className="font-bold mb-1">{t(String(k))}</p>
              <ul className="list-disc ps-5 space-y-0.5">{(items as { code: string; text: Bi }[]).slice(0, 5).map((i) => <li key={i.code}>{L(i.text)}</li>)}</ul>
            </div>
          ) : null,
        )}
      </div>
      {s.reports?.[0] && (
        <Button variant="outline" size="sm" onClick={() => download(s.reports![0].id, s.reports![0].version_label)}>
          <Download className="h-4 w-4" aria-hidden="true" /> {t("results.downloadSchool")}
        </Button>
      )}
      <p className="text-xs text-ink-soft">{t("results.teacherNote")}</p>
    </Card>
  );
}
