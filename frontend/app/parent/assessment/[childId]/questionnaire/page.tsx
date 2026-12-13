"use client";

/**
 * Parent educational questionnaire (steps A–F + review). Progressive, saved at every step,
 * resumable. Educational context only — no pregnancy / birth / full medical history.
 * Selected difficulties are never interpreted as clinical symptoms.
 */
import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft, ArrowRight, BookOpen, Brain, CalendarClock, Check, Clock, Ear, Eye, Hand, Heart, Layers, ListChecks, Lock, MessageCircle,
  MousePointerClick, Music, Palette, PauseCircle, PencilLine, Puzzle, Rocket, Shapes, Smile, Sparkles, Sprout, Target, Type, Users, Volume2, Zap,
} from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Button, Card, ChoiceCard, Input, Select, Textarea, cn } from "@/components/ui";
import { Owl } from "@/components/illustrations";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

type Answers = {
  context: { pseudonym?: string; age?: number; grade?: string; preferred_language?: "fr" | "ar"; subjects?: string[]; diagnosis?: string; existing_accommodations?: string[]; specialist_recommendations?: string };
  school_difficulties: string[];
  difficulty_note?: string;
  strengths: { interests?: string[]; favorite_activities?: string[]; independent_activities?: string; home_strategies?: string; favorite_subjects?: string[] };
  accessibility: string[];
  autonomy: Record<string, string>;
  priorities: string[];
};
const EMPTY: Answers = { context: {}, school_difficulties: [], strengths: {}, accessibility: [], autonomy: {}, priorities: [] };

const GRADES = ["1e année primaire", "2e année primaire", "3e année primaire", "4e année primaire", "5e année primaire", "6e année primaire", "7e année de base", "8e année de base"];
const SUBJECTS = ["math", "reading", "arabic", "french", "science", "writing"];
const DIFFICULTIES: [string, React.ElementType][] = [
  ["reading_instructions", BookOpen], ["written_info", Type], ["oral_instructions", Ear], ["math", Layers], ["writing", PencilLine], ["copying_board", Eye],
  ["organizing_materials", Puzzle], ["homework_completion", ListChecks], ["remembering_instructions", Brain], ["multi_step", Target], ["engagement", Zap],
  ["changes", CalendarClock], ["asking_help", MessageCircle], ["participation", Users],
];
const INTERESTS: [string, React.ElementType][] = [["animals", Heart], ["music", Music], ["sports", Rocket], ["nature", Sprout], ["drawing", Palette], ["stories", BookOpen], ["building", Shapes], ["colors", Sparkles]];
const ACCESS: [string, React.ElementType][] = [
  ["larger_text", Type], ["short_instructions", ListChecks], ["audio_instructions", Volume2], ["visual_examples", Eye], ["reduced_distractions", Target],
  ["reduced_animations", PauseCircle], ["extra_time", Clock], ["alternative_interaction", Hand], ["pointer_help", MousePointerClick],
  ["hearing_accommodation", Ear], ["visual_accommodation", Eye], ["breaks", Smile],
];
const AUTONOMY = ["schoolbag", "materials", "start_homework", "routines", "belongings", "ask_help", "familiar_activity"];
const AUTONOMY_LEVELS = ["independent", "with_help", "not_yet", "not_relevant"];
const PRIORITIES: [string, React.ElementType][] = [
  ["understanding_lessons", BookOpen], ["homework_independence", ListChecks], ["reading_accessibility", Type], ["math_understanding", Layers],
  ["organization", Puzzle], ["confidence", Smile], ["participation", Users], ["accommodations", Sparkles],
];
const STEPS = ["context", "difficulties", "strengths", "accessibility", "autonomy", "priorities", "review"] as const;

export default function QuestionnairePage() {
  const { childId } = useParams<{ childId: string }>();
  const router = useRouter();
  const { t } = useI18n();
  const errorText = useErrorText();
  const [step, setStep] = useState(1);
  const [a, setA] = useState<Answers>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await apiFetch<{ child: { pseudonym: string; age?: number; grade?: string; preferred_language?: "fr" | "ar" }; questionnaire: { current_step: number; answers: Partial<Answers> } }>(
          `/api/initial-assessment/children/${childId}/questionnaire`,
        );
        const ans = { ...EMPTY, ...(r.questionnaire.answers || {}) } as Answers;
        ans.context = { pseudonym: r.child.pseudonym, age: r.child.age, grade: r.child.grade, preferred_language: r.child.preferred_language, ...ans.context };
        setA(ans);
        setStep(Math.min(7, Math.max(1, r.questionnaire.current_step || 1)));
      } catch (err) {
        toast.error(errorText(err));
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childId]);

  const save = async (nextStep: number, completed = false) => {
    setSaving(true);
    try {
      await apiFetch(`/api/initial-assessment/children/${childId}/questionnaire`, { method: "PUT", json: { current_step: nextStep, completed, answers: a } });
      return true;
    } catch (err) {
      toast.error(errorText(err));
      return false;
    } finally {
      setSaving(false);
    }
  };
  const go = async (n: number) => {
    if (await save(n)) {
      setStep(n);
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  const toggle = (list: string[] = [], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const ctx = a.context;
  const setCtx = (patch: Partial<Answers["context"]>) => setA({ ...a, context: { ...ctx, ...patch } });
  const setStr = (patch: Partial<Answers["strengths"]>) => setA({ ...a, strengths: { ...a.strengths, ...patch } });
  const interestLabels = (a.strengths.interests || []);

  const cardGrid = (items: [string, React.ElementType][], selected: string[], onPick: (v: string) => void, ns: string, tone: "brand" | "mint" | "sky" | "peach" | "sun" = "brand") => (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {items.map(([code, Icon]) => (
        <ChoiceCard key={code} selected={selected.includes(code)} onClick={() => onPick(code)} tone={tone}>
          <Icon className="h-6 w-6 text-brand-700 mb-2" aria-hidden="true" />
          <span className="block font-bold leading-tight">{t(`${ns}.${code}`)}</span>
        </ChoiceCard>
      ))}
    </div>
  );

  if (loading) return <WorkspaceShell role="parent"><p className="p-8 text-ink-soft">{t("adventure.loading")}</p></WorkspaceShell>;

  return (
    <WorkspaceShell role="parent">
      <div className="max-w-4xl mx-auto space-y-6">
        <Card tone="lavender" className="flex flex-wrap items-center gap-5">
          <Owl size={88} mood="explaining" />
          <div className="flex-1 min-w-[240px] space-y-1">
            <p className="text-sm font-bold text-brand-700">{t("questionnaire.eyebrow")}</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold">{t("questionnaire.title", { name: ctx.pseudonym || "" })}</h1>
            <p className="text-ink-soft">{t("questionnaire.intro")}</p>
          </div>
        </Card>

        <ol className="flex flex-wrap gap-2" aria-label={t("questionnaire.progress")}>
          {STEPS.map((s, i) => (
            <li key={s}>
              <button type="button" onClick={() => go(i + 1)} aria-current={step === i + 1 ? "step" : undefined}
                className={cn("inline-flex items-center gap-2 rounded-full border-2 px-3 py-1.5 text-sm font-bold cursor-pointer", step === i + 1 ? "border-brand-600 bg-brand-600 text-white" : i + 1 < step ? "border-mint-300 bg-mint-50" : "border-line bg-white")}>
                {i + 1 < step ? <Check className="h-4 w-4" aria-hidden="true" /> : <span aria-hidden="true">{i + 1}</span>} {t(`questionnaire.step_${s}`)}
              </button>
            </li>
          ))}
        </ol>

        <Card className="space-y-6">
          <div>
            <h2 className="text-xl font-extrabold">{t(`questionnaire.step_${STEPS[step - 1]}`)}</h2>
            <p className="text-sm text-ink-soft">{t(`questionnaire.help_${STEPS[step - 1]}`)}</p>
          </div>

          {step === 1 && (
            <div className="grid sm:grid-cols-2 gap-4">
              <Input label={t("questionnaire.pseudonym")} value={ctx.pseudonym || ""} maxLength={40} onChange={(e) => setCtx({ pseudonym: e.target.value })} hint={t("questionnaire.pseudonymHint")} />
              <Input label={t("questionnaire.age")} type="number" min={4} max={16} value={ctx.age ?? ""} onChange={(e) => setCtx({ age: e.target.value ? Number(e.target.value) : undefined })} />
              <Select label={t("questionnaire.grade")} value={ctx.grade || ""} onChange={(e) => setCtx({ grade: e.target.value })}>
                <option value="">—</option>
                {GRADES.map((g, i) => <option key={g} value={g}>{t(`questionnaire.grade_${i + 1}`)}</option>)}
              </Select>
              <div className="space-y-1.5">
                <span className="block text-sm font-semibold">{t("questionnaire.language")}</span>
                <div className="flex gap-2">
                  {(["fr", "ar"] as const).map((l) => (
                    <ChoiceCard key={l} selected={ctx.preferred_language === l} onClick={() => setCtx({ preferred_language: l })} className="flex-1 py-3"><span className="font-bold">{t(`adventure.lang_${l}`)}</span></ChoiceCard>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <span className="block text-sm font-semibold">{t("questionnaire.subjects")}</span>
                <div className="flex flex-wrap gap-2">
                  {SUBJECTS.map((s) => (
                    <button key={s} type="button" aria-pressed={(ctx.subjects || []).includes(s)} onClick={() => setCtx({ subjects: toggle(ctx.subjects, s) })}
                      className={cn("rounded-full border-2 px-4 py-2 text-sm font-bold cursor-pointer", (ctx.subjects || []).includes(s) ? "border-brand-600 bg-brand-50" : "border-line bg-white")}>{t(`questionnaire.subject_${s}`)}</button>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2 rounded-2xl border-2 border-dashed border-brand-200 bg-bg-lavender/60 p-4 space-y-3">
                <p className="flex items-center gap-2 text-sm font-bold"><Lock className="h-4 w-4" aria-hidden="true" /> {t("questionnaire.privateBlock")}</p>
                <Input label={t("questionnaire.diagnosis")} value={ctx.diagnosis || ""} maxLength={120} onChange={(e) => setCtx({ diagnosis: e.target.value })} hint={t("questionnaire.diagnosisHint")} />
              </div>
              <Input className="sm:col-span-2" label={t("questionnaire.accommodations")} value={(ctx.existing_accommodations || []).join(", ")} hint={t("questionnaire.commaHint")}
                onChange={(e) => setCtx({ existing_accommodations: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
              <div className="sm:col-span-2">
                <Textarea label={t("questionnaire.specialist")} value={ctx.specialist_recommendations || ""} maxLength={1500} rows={3} onChange={(e) => setCtx({ specialist_recommendations: e.target.value })} hint={t("questionnaire.specialistHint")} />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {cardGrid(DIFFICULTIES, a.school_difficulties, (v) => setA({ ...a, school_difficulties: toggle(a.school_difficulties, v) }), "questionnaire.diff", "peach")}
              <Textarea label={t("questionnaire.diffNote")} value={a.difficulty_note || ""} rows={3} maxLength={1500} onChange={(e) => setA({ ...a, difficulty_note: e.target.value })} />
              <p className="text-xs text-ink-soft">{t("questionnaire.notSymptoms")}</p>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <span className="block text-sm font-semibold">{t("questionnaire.interests")}</span>
              {cardGrid(INTERESTS, (a.strengths.interests || []).map((x) => INTERESTS.find(([c]) => t(`questionnaire.int.${c}`) === x)?.[0] || x),
                (code) => { const label = t(`questionnaire.int.${code}`); setStr({ interests: toggle(interestLabels, label) }); }, "questionnaire.int", "mint")}
              <Input label={t("questionnaire.favoriteActivities")} value={(a.strengths.favorite_activities || []).join(", ")} hint={t("questionnaire.commaHint")}
                onChange={(e) => setStr({ favorite_activities: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
              <Textarea label={t("questionnaire.independent")} value={a.strengths.independent_activities || ""} rows={2} maxLength={400} onChange={(e) => setStr({ independent_activities: e.target.value })} />
              <Textarea label={t("questionnaire.strategies")} value={a.strengths.home_strategies || ""} rows={2} maxLength={400} onChange={(e) => setStr({ home_strategies: e.target.value })} />
              <p className="text-xs text-ink-soft">{t("questionnaire.personalize")}</p>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              {cardGrid(ACCESS, a.accessibility, (v) => setA({ ...a, accessibility: toggle(a.accessibility, v) }), "questionnaire.acc", "sky")}
              <p className="text-xs text-ink-soft">{t("questionnaire.keptActive")}</p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              {AUTONOMY.map((k) => (
                <div key={k} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line p-3">
                  <span className="font-semibold">{t(`questionnaire.auto_${k}`)}</span>
                  <div role="radiogroup" aria-label={t(`questionnaire.auto_${k}`)} className="flex flex-wrap gap-1.5">
                    {AUTONOMY_LEVELS.map((lv) => (
                      <button key={lv} type="button" role="radio" aria-checked={a.autonomy[k] === lv} onClick={() => setA({ ...a, autonomy: { ...a.autonomy, [k]: lv } })}
                        className={cn("rounded-xl border-2 px-3 py-1.5 text-sm font-bold cursor-pointer", a.autonomy[k] === lv ? "border-brand-600 bg-brand-50" : "border-line bg-white")}>{t(`questionnaire.level_${lv}`)}</button>
                    ))}
                  </div>
                </div>
              ))}
              <p className="text-xs text-ink-soft">{t("questionnaire.autonomyOptional")}</p>
            </div>
          )}

          {step === 6 && cardGrid(PRIORITIES, a.priorities, (v) => setA({ ...a, priorities: toggle(a.priorities, v) }), "questionnaire.prio", "sun")}

          {step === 7 && (
            <div className="space-y-4">
              <dl className="grid sm:grid-cols-2 gap-3 text-sm">
                {[
                  ["questionnaire.pseudonym", ctx.pseudonym], ["questionnaire.age", ctx.age], ["questionnaire.step_difficulties", a.school_difficulties.map((d) => t(`questionnaire.diff.${d}`)).join(", ")],
                  ["questionnaire.interests", interestLabels.join(", ")], ["questionnaire.step_accessibility", a.accessibility.map((d) => t(`questionnaire.acc.${d}`)).join(", ")],
                  ["questionnaire.step_priorities", a.priorities.map((d) => t(`questionnaire.prio.${d}`)).join(", ")],
                ].map(([k, v]) => (
                  <div key={String(k)} className="rounded-2xl bg-bg-lavender/60 p-3"><dt className="font-bold">{t(String(k))}</dt><dd className="text-ink-soft">{String(v ?? "") || "—"}</dd></div>
                ))}
              </dl>
              <p className="text-sm text-ink-soft">{t("questionnaire.reviewNote")}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
            <Button variant="ghost" onClick={() => go(Math.max(1, step - 1))} disabled={step === 1 || saving}><ArrowLeft className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("questionnaire.back")}</Button>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={async () => { if (await save(step)) { toast.success(t("questionnaire.savedLater")); router.push(`/parent/children/${childId}`); } }} disabled={saving}>{t("questionnaire.later")}</Button>
              {step < 7 ? (
                <Button onClick={() => go(step + 1)} loading={saving}>{t("questionnaire.next")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" /></Button>
              ) : (
                <Button variant="sun" size="lg" loading={saving} onClick={async () => { if (await save(7, true)) router.push(`/child/assessment/${childId}`); }}>
                  <Sparkles className="h-5 w-5" aria-hidden="true" /> {t("questionnaire.startAdventure")}
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    </WorkspaceShell>
  );
}
