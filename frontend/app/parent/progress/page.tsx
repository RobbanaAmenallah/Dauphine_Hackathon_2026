"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { HandHelping, ListChecks, Shapes } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Select, Skeleton, StatCard, useLabels } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Analytics {
  total_completed: number;
  independent_successes: number;
  indicators?: { text: string }[];
  by_representation?: { representation: string; independent_successes: number; assisted_successes: number; unsuccessful: number }[];
  timeline?: { date: string; concept_id: string; representation: string; is_correct: boolean | null; assistance: string }[];
}

export default function ParentProgressPage() {
  const { t, dir, formatDate, locale } = useI18n();
  const labels = useLabels();
  const [children, setChildren] = useState<{ id: string; pseudonym: string }[]>([]);
  const [childId, setChildId] = useState("");
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    apiFetch<{ id: string; pseudonym: string }[]>("/api/children")
      .then((c) => {
        setChildren(c);
        if (c.length) setChildId(c[0].id);
        else setLoading(false);
      })
      .catch(() => {
        setFailed(true);
        setLoading(false);
      });
  }, []);

  const load = useCallback(() => {
    if (!childId) return;
    setLoading(true);
    setFailed(false);
    apiFetch<Analytics>(`/api/analytics/parent?child_id=${childId}`)
      .then(setData)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [childId]);

  useEffect(() => {
    load();
  }, [load, locale]);

  const chartData = (data?.by_representation || []).map((r) => ({ ...r, label: labels.rep(r.representation) }));
  const rtl = dir === "rtl";

  return (
    <WorkspaceShell role="parent">
      <div className="space-y-8">
        <PageHeader
          title={t("progress.title")}
          description={t("progress.intro")}
          illustration="progress"
          actions={
            children.length > 1 ? (
              <div className="min-w-[180px]">
                <Select label={t("parent.chooseChild")} value={childId} onChange={(e) => setChildId(e.target.value)}>
                  {children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.pseudonym}
                    </option>
                  ))}
                </Select>
              </div>
            ) : undefined
          }
        />

        {loading ? (
          <div className="grid sm:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-28" />
            ))}
          </div>
        ) : failed ? (
          <ErrorState onRetry={load} />
        ) : !data || data.total_completed === 0 ? (
          <EmptyState illustration="progress" title={t("progress.emptyTitle")} description={t("progress.emptyBody")} />
        ) : (
          <>
            <div className="grid sm:grid-cols-3 gap-4">
              <StatCard label={t("progress.completed")} value={data.total_completed} tone="purple" icon={<ListChecks className="h-5 w-5" />} />
              <StatCard label={t("progress.independent")} value={data.independent_successes} tone="mint" icon={<HandHelping className="h-5 w-5" />} hint={t("progress.independentHint")} />
              <StatCard label={t("progress.representations")} value={data.by_representation?.length || 0} tone="sky" icon={<Shapes className="h-5 w-5" />} />
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              <Card className="space-y-3">
                <h2 className="text-lg font-extrabold">{t("progress.byRepTitle")}</h2>
                <p className="text-sm text-ink-soft">{t("progress.byRepIntro")}</p>
                <div className="h-72 w-full" role="img" aria-label={t("progress.chartAria")}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E7E3F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} reversed={rtl} />
                      <YAxis allowDecimals={false} orientation={rtl ? "right" : "left"} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="independent_successes" name={t("progress.legendIndependent")} fill="#16794D" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="assisted_successes" name={t("progress.legendAssisted")} fill="#FFD66B" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="unsuccessful" name={t("progress.legendExploring")} fill="#6941C6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {/* Text alternative for the chart */}
                <table className="sr-only">
                  <caption>{t("progress.byRepTitle")}</caption>
                  <thead>
                    <tr>
                      <th>{t("progress.representation")}</th>
                      <th>{t("progress.legendIndependent")}</th>
                      <th>{t("progress.legendAssisted")}</th>
                      <th>{t("progress.legendExploring")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.map((r) => (
                      <tr key={r.representation}>
                        <td>{r.label}</td>
                        <td>{r.independent_successes}</td>
                        <td>{r.assisted_successes}</td>
                        <td>{r.unsuccessful}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              <Card className="space-y-4">
                <h2 className="text-lg font-extrabold">{t("progress.readable")}</h2>
                <ul className="space-y-2.5">
                  {(data.indicators || []).map((ind, i) => (
                    <li key={i} className="rounded-xl bg-surface px-4 py-3 text-sm">
                      {ind.text}
                    </li>
                  ))}
                </ul>
                <div className="pt-3 border-t border-line space-y-2">
                  <h3 className="text-sm font-bold text-ink-soft">{t("progress.history")}</h3>
                  {(data.timeline || [])
                    .slice(-6)
                    .reverse()
                    .map((x, i) => (
                      <div key={i} className="flex flex-wrap items-center justify-between gap-2 text-sm py-1">
                        <span>
                          <span className="text-ink-faint">{formatDate(x.date)}</span> · {labels.concept(x.concept_id)} · {labels.rep(x.representation)}
                        </span>
                        <Badge tone={x.is_correct ? "success" : "warm"}>{labels.assist(x.assistance)}</Badge>
                      </div>
                    ))}
                </div>
              </Card>
            </div>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
}
