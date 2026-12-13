"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, X as XIcon } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Button, Card, ErrorState, Input, PageHeader, PageSkeleton, SectionTitle } from "@/components/ui";
import { ExerciseBlock } from "@/components/exercise-blocks";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

import type { Block } from "@/components/exercise-blocks";
interface Exercise { exercise_id: string; question: string; blocks: Block[]; hints: string[]; representation: string; skill_id: string; role: string }
interface Learner { learner_id: string; label: string; is_fictional: boolean; open_exercise: Exercise | null; mastery: Record<string, number>; profile: { accessibility_requirements: Record<string, boolean> } }
interface Step { step: string; status: string; latency_ms?: number; detail?: Record<string, unknown> }
interface Hit { chunk_id: string; score: number; source: string; text: string; metadata: { url?: string } }
interface Check { layer: string; name: string; passed: boolean; detail?: string }
interface Trace {
  pipeline: Step[];
  bkt: { prior: number; predicted_p_correct: number; posterior_after_evidence: number; mastery_after: number; params: Record<string, number>; skipped_reason?: string };
  queries: { pedagogical: string; accessibility: string } | null;
  retrieval: { pedagogical: { hits: Hit[]; embedding_model: string }; accessibility: { hits: Hit[] } } | null;
  plan: { hard_constraints: Record<string, unknown>; soft_preferences: Record<string, unknown>; representation: string } | null;
  validation: { status: string; checks: Check[] } | null;
}
interface Decision { action: string; rule_id: string; reason: string; representation: string; mastery_before: number; mastery_after: number }
interface Result { duplicate: boolean; feedback: string; decision: Decision; trace: Trace; next_exercise: Exercise | null }
interface Point { seq: number; mastery: number }
interface Matrix { skills: string[]; rows: { learner_id: string; label: string; mastery: Record<string, number> }[] }

function Pct({ v }: { v: number }) { return <span className="tabular-nums">{v.toFixed(4)}</span>; }

export default function StudioPage() {
  const { t } = useI18n();
  const [learners, setLearners] = useState<Learner[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [matrix, setMatrix] = useState<Matrix | null>(null);
  const [hints, setHints] = useState(0);

  const refresh = useCallback(async (keep?: string | null) => {
    try {
      await apiFetch("/api/adaptive/demo/setup", { method: "POST" }); // idempotent: three fictional learners
      const ls = (await apiFetch<{ learners: Learner[] }>("/api/adaptive/learners")).learners;
      setLearners(ls);
      const id = keep && ls.some((l) => l.learner_id === keep) ? keep : ls[0]?.learner_id ?? null;
      setSel(id);
      if (id) setPoints((await apiFetch<{ points: Point[] }>(`/api/adaptive/learners/${id}/mastery/addition_basic`)).points);
      setMatrix(await apiFetch<Matrix>("/api/adaptive/class/matrix"));
      setState("ready");
    } catch { setState("error"); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const learner = learners.find((l) => l.learner_id === sel);
  const select = async (id: string) => {
    setSel(id); setResult(null); setAnswer(""); setHints(0);
    setPoints((await apiFetch<{ points: Point[] }>(`/api/adaptive/learners/${id}/mastery/addition_basic`)).points);
  };
  const submit = async () => {
    if (!learner?.open_exercise || busy) return;
    setBusy(true);
    try {
      const r = await apiFetch<Result>(`/api/adaptive/learners/${learner.learner_id}/answer`, {
        method: "POST", json: { exercise_id: learner.open_exercise.exercise_id, answer, hints_used: hints, idempotency_key: `ui-${learner.open_exercise.exercise_id}` },
      });
      setResult(r); setAnswer(""); setHints(0);
      await refresh(learner.learner_id);
    } catch { setState("error"); } finally { setBusy(false); }
  };

  if (state === "loading") return <WorkspaceShell role="teacher"><PageSkeleton /></WorkspaceShell>;
  if (state === "error") return <WorkspaceShell role="teacher"><ErrorState title={t("studio.error")} onRetry={() => void refresh(sel)} /></WorkspaceShell>;
  const ex = learner?.open_exercise;
  const tr = result?.trace;

  return (
    <WorkspaceShell role="teacher">
      <PageHeader title={t("studio.title")} description={t("studio.subtitle")} />
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <aside aria-label={t("studio.learners")} className="space-y-3">
          <SectionTitle>{t("studio.learners")}</SectionTitle>
          {learners.map((l) => (
            <button key={l.learner_id} onClick={() => void select(l.learner_id)} aria-pressed={l.learner_id === sel}
              className={`w-full rounded-2xl border p-4 text-start focus-visible:outline focus-visible:outline-2 ${l.learner_id === sel ? "border-brand-600 bg-brand-50" : "border-line bg-white"}`}>
              <div className="font-bold">{l.label}</div>
              <Badge tone="warm">{t("studio.fictional")}</Badge>
              <div className="mt-1 text-xs text-ink-soft">{t("studio.mastery")}: {l.mastery.addition_basic !== undefined ? l.mastery.addition_basic.toFixed(3) : t("studio.notObserved")}</div>
            </button>
          ))}
        </aside>
        <div className="space-y-6">
          <Card>
            <SectionTitle>{t("studio.exercise")}</SectionTitle>
            {ex ? (
              <div className="space-y-4" style={{ lineHeight: learner?.profile ? 1.7 : 1.5 }}>
                <div className="flex gap-2"><Badge tone="purple">{ex.representation}</Badge><Badge>{ex.role}</Badge></div>
                {ex.blocks.map((b, i) => <ExerciseBlock key={i} b={b} />)}
                {ex.hints.length > 0 && (<div><Button variant="ghost" size="sm" onClick={() => setHints((h) => Math.min(h + 1, ex.hints.length))}>{t("studio.hint")}</Button>
                  <ul>{ex.hints.slice(0, hints).map((h, i) => <li key={i}>• {h}</li>)}</ul></div>)}
                <form className="flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
                  <label className="grow"><span className="text-sm font-semibold">{t("studio.answer")}</span>
                    <Input value={answer} onChange={(e) => setAnswer(e.target.value)} inputMode="numeric" autoComplete="off" /></label>
                  <Button type="submit" loading={busy} disabled={!answer.trim()}>{t("studio.submit")}</Button>
                </form>
              </div>
            ) : <p>{t("studio.noExercise")}</p>}
            {result && (
              <div role="status" className="mt-4 rounded-xl bg-mint-50 p-3 font-semibold">
                {result.feedback} {result.duplicate && <span>{t("studio.duplicate")}</span>}
              </div>
            )}
          </Card>

          {tr && result && (
            <>
              <Card>
                <SectionTitle>{t("studio.pipelineTitle")}</SectionTitle>
                <p className="text-sm text-ink-soft">{t("studio.pipelineHint")}</p>
                <ol className="mt-3 flex flex-wrap gap-2">
                  {tr.pipeline.map((s, i) => (
                    <li key={i} className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm">
                      {s.status === "ok" ? <Check className="size-4 text-mint-700" aria-label={t("studio.ok")} /> : <XIcon className="size-4 text-candy-700" aria-label={t("studio.failed")} />}
                      <span className="font-semibold">{t(`studio.step_${s.step}`)}</span>
                      {s.latency_ms !== undefined && <span className="text-xs text-ink-soft">{s.latency_ms} {t("studio.ms")}</span>}
                    </li>
                  ))}
                </ol>
              </Card>
              <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                  <SectionTitle>{t("studio.decisionTitle")}</SectionTitle>
                  <dl className="space-y-1 text-sm">
                    <div><dt className="inline font-semibold">{t("studio.rule")} : </dt><dd className="inline"><code>{result.decision.rule_id}</code></dd></div>
                    <div><dt className="inline font-semibold">{t("studio.action")} : </dt><dd className="inline">{t(`studio.act_${result.decision.action}`)}</dd></div>
                    <div><dt className="inline font-semibold">{t("studio.representation")} : </dt><dd className="inline">{result.decision.representation}</dd></div>
                    <div><dt className="font-semibold">{t("studio.reason")}</dt><dd>{result.decision.reason}</dd></div>
                  </dl>
                  {tr.bkt.skipped_reason && <p className="mt-2 text-sm">{t("studio.lowEvidence")}</p>}
                </Card>
                <Card>
                  <SectionTitle>{t("studio.bktTitle")}</SectionTitle>
                  <table className="w-full text-sm"><tbody>
                    <tr><th scope="row" className="text-start">{t("studio.prior")}</th><td><Pct v={tr.bkt.prior} /></td></tr>
                    <tr><th scope="row" className="text-start">{t("studio.predicted")}</th><td><Pct v={tr.bkt.predicted_p_correct} /></td></tr>
                    <tr><th scope="row" className="text-start">{t("studio.afterEvidence")}</th><td><Pct v={tr.bkt.posterior_after_evidence} /></td></tr>
                    <tr><th scope="row" className="text-start">{t("studio.after")}</th><td><Pct v={tr.bkt.mastery_after} /></td></tr>
                    <tr><th scope="row" className="text-start">{t("studio.params")}</th><td><code>{JSON.stringify(tr.bkt.params)}</code></td></tr>
                  </tbody></table>
                </Card>
              </div>
              {tr.retrieval && tr.queries && (
                <Card>
                  <SectionTitle>{t("studio.ragTitle")}</SectionTitle>
                  <p className="text-xs text-ink-soft">{t("studio.scoreNote")} ({tr.retrieval.pedagogical.embedding_model})</p>
                  <div className="grid gap-4 md:grid-cols-2">
                    {([["pedagogical", t("studio.pedQuery")], ["accessibility", t("studio.accQuery")]] as const).map(([kb, label]) => (
                      <div key={kb}>
                        <h3 className="font-bold">{label}</h3>
                        <p className="text-sm italic">{tr.queries![kb]}</p>
                        <ul className="mt-2 space-y-2">
                          {tr.retrieval![kb].hits.length === 0 && <li>{t("studio.noHits")}</li>}
                          {tr.retrieval![kb].hits.map((h) => (
                            <li key={h.chunk_id} className="rounded-xl border border-line p-2 text-sm">
                              <div className="flex justify-between"><code>{h.chunk_id}</code><span>{t("studio.score")}: {h.score}</span></div>
                              <p>{h.text}</p>
                              <p className="text-xs text-ink-soft">{t("studio.source")}: {h.source}{h.metadata.url ? ` — ${h.metadata.url}` : ""}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
              {tr.validation && (
                <Card>
                  <SectionTitle>{t("studio.validationTitle")}</SectionTitle>
                  <ul className="grid gap-1 sm:grid-cols-2 text-sm">
                    {tr.validation.checks.map((c, i) => (
                      <li key={i} className="flex items-center gap-2">
                        {c.passed ? <Check className="size-4 text-mint-700" aria-label={t("studio.passed")} /> : <XIcon className="size-4 text-candy-700" aria-label={t("studio.notPassed")} />}
                        <span>{c.layer} · {c.name}</span>
                      </li>))}
                  </ul>
                </Card>
              )}
            </>
          )}

          <Card>
            <SectionTitle>{t("studio.bktTitle")}</SectionTitle>
            <p className="text-sm text-ink-soft">{t("studio.bktNote")}</p>
            <div className="h-56" role="img" aria-label={t("studio.bktTitle")}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ left: 0, right: 12, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="seq" label={{ value: t("studio.attempt"), position: "insideBottom", offset: -2 }} />
                  <YAxis domain={[0, 1]} />
                  <Tooltip />
                  <ReferenceLine y={0.9} strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="mastery" stroke="#7565BD" strokeWidth={3} dot={{ r: 5 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {matrix && (
            <Card>
              <SectionTitle>{t("studio.matrixTitle")}</SectionTitle>
              <p className="text-sm text-ink-soft">{t("studio.matrixNote")}</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr><th scope="col" className="text-start"> </th>{matrix.skills.map((s) => <th key={s} scope="col">{s}</th>)}</tr></thead>
                  <tbody>{matrix.rows.map((r) => (
                    <tr key={r.learner_id}><th scope="row" className="text-start">{r.label}</th>
                      {matrix.skills.map((s) => <td key={s} className="text-center tabular-nums">{r.mastery[s] !== undefined ? r.mastery[s].toFixed(3) : "—"}</td>)}</tr>))}</tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
