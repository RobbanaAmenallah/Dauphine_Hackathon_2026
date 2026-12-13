"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, Camera, CheckCircle2, Eye, FileCheck2, Play, Printer } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import {
  Badge,
  Button,
  Card,
  ChoiceCard,
  ErrorState,
  ForeignText,
  Input,
  MathText,
  Modal,
  PageSkeleton,
  ProvenanceBadge,
  RepresentationBadge,
  Select,
  Textarea,
  cn,
  useLabels,
} from "@/components/ui";
import { AudioControls, MathVisual } from "@/components/math-visuals";
import { AdaptiveLoop } from "@/components/adaptive-loop";
import { RecommendationCard, type Recommendation } from "@/components/recommendation-card";
import { apiFetch, apiUpload, downloadPdf } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";
import { SceneBackground } from "@/components/scenery";

const ASSISTANCE_IDS = ["independent", "repeated_instruction", "hint", "substantial_help", "not_completed"] as const;

interface Exercise {
  title?: string;
  instruction?: string;
  learning_objective?: string;
  steps?: string[];
  visual?: Record<string, unknown> | null;
  audio_script?: string | null;
  expected_answer?: string;
  correction_explanation?: string;
  adaptation_rationale?: string;
  concept_id?: string;
  representation?: string;
  difficulty?: number;
  language?: "fr" | "ar";
}
interface Variant {
  id: string;
  child_id: string;
  assignment_id?: string | null;
  representation?: string;
  provenance?: string;
  content: Exercise;
  child?: { pseudonym: string; preferred_language?: "fr" | "ar" };
}
interface AttemptResult {
  recommendation?: Recommendation | null;
  next_variant?: { id: string; representation?: string; content?: Exercise } | null;
  duplicate?: boolean;
}

function ParentHomeworkDetailInner() {
  const { variantId } = useParams<{ variantId: string }>();
  const search = useSearchParams();
  const { t, locale } = useI18n();
  const labels = useLabels();
  const errorText = useErrorText();
  const fromChild = search.get("childAnswer");

  const [variant, setVariant] = useState<Variant | null>(null);
  const [failed, setFailed] = useState(false);
  const [childAnswer, setChildAnswer] = useState(fromChild || "");
  const [completionMode, setCompletionMode] = useState<"digital" | "paper">(fromChild ? "digital" : "paper");
  const [assistance, setAssistance] = useState<string>("independent");
  const [isCorrect, setIsCorrect] = useState<string>("auto");
  const [observation, setObservation] = useState("");
  const [nextLang, setNextLang] = useState<"fr" | "ar">(locale);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [preview, setPreview] = useState<{ kind: "worksheet" | "correction"; html: string } | null>(null);
  const [photoNote, setPhotoNote] = useState<string | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    apiFetch<Variant>(`/api/variants/${variantId}`)
      .then((v) => {
        setVariant(v);
        setNextLang(v.content?.language || v.child?.preferred_language || locale);
      })
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantId]);
  useEffect(load, [load]);

  const exercise = variant?.content;
  const contentLang = exercise?.language || "fr";

  const openPreview = async (kind: "worksheet" | "correction") => {
    try {
      const html = await apiFetch<string>(`/api/variants/${variantId}/print?kind=${kind}`);
      setPreview({ kind, html });
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const pdf = (kind: "worksheet" | "correction") => downloadPdf(variantId, kind).catch((e) => toast.error(errorText(e)));

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !variant) return;
    const fd = new FormData();
    fd.append("child_id", variant.child_id);
    fd.append("photo", f);
    try {
      const data = await apiUpload<{ proposed_answer?: string; confidence_note?: string }>("/api/attempts/extract-photo", fd);
      if (data.proposed_answer) setChildAnswer(data.proposed_answer);
      setPhotoNote(data.confidence_note || null);
      toast.info(t("homework.photoCheck"));
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variant || !exercise) return;
    setBusy(true);
    try {
      const expected = String(exercise.expected_answer || "").trim().toLowerCase();
      const computedCorrect =
        assistance === "not_completed" ? null : isCorrect === "yes" ? true : isCorrect === "no" ? false : childAnswer.trim().toLowerCase() === expected;
      const res = await apiFetch<AttemptResult>("/api/attempts", {
        method: "POST",
        json: {
          child_id: variant.child_id,
          variant_id: variant.id,
          assignment_id: variant.assignment_id,
          concept_id: exercise.concept_id || "fraction_of_quantity",
          representation: variant.representation || exercise.representation || "accessible_text",
          difficulty: exercise.difficulty || 2,
          child_answer: childAnswer || null,
          is_correct: computedCorrect,
          assistance,
          completion_mode: completionMode,
          answer_source: fromChild ? "child_digital" : "adult_entry",
          observation: observation.trim() || null,
          idempotency_key: `attempt-${variant.id}-${Date.now()}`,
          generate_next: true,
          target_language: nextLang,
        },
      });
      setResult(res);
      toast.success(t("homework.resultSaved"));
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (failed) {
    return (
      <WorkspaceShell role="parent">
        <ErrorState onRetry={load} />
      </WorkspaceShell>
    );
  }
  if (!variant || !exercise) {
    return (
      <WorkspaceShell role="parent">
        <PageSkeleton />
      </WorkspaceShell>
    );
  }

  const loopStep = result?.next_variant ? 5 : result?.recommendation ? 3 : fromChild ? 1 : 0;

  return (
    <WorkspaceShell role="parent">
      <div className="space-y-6">
        <div className="relative isolate overflow-hidden flex flex-wrap items-center justify-between gap-4 rounded-[2rem] border border-white p-6 sm:p-7 shadow-soft">
          <SceneBackground variant="sky" hills={false} />
          <div className="relative space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="purple">{variant.child?.pseudonym}</Badge>
              <RepresentationBadge rep={variant.representation} />
              <Badge tone="neutral">{t(`common.langName.${contentLang}`)}</Badge>
              <ProvenanceBadge provenance={variant.provenance} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              <ForeignText text={exercise.title} lang={contentLang} />
            </h1>
            {exercise.learning_objective && (
              <p className="text-ink-soft">
                {t("parent.objective")} <ForeignText text={exercise.learning_objective} lang={contentLang} />
              </p>
            )}
          </div>
          <div className="relative flex flex-wrap gap-2">
            <Link href={`/child/homework/${variant.id}`}>
              <Button>
                <Play className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("parent.startWithChild")}
              </Button>
            </Link>
            <Button variant="outline" onClick={() => openPreview("worksheet")}>
              <Eye className="h-4 w-4" aria-hidden="true" /> {t("homework.previewA4")}
            </Button>
            <Button variant="outline" onClick={() => pdf("worksheet")}>
              <Printer className="h-4 w-4" aria-hidden="true" /> {t("homework.pdfStudent")}
            </Button>
            <Button variant="ghost" onClick={() => pdf("correction")}>
              <FileCheck2 className="h-4 w-4" aria-hidden="true" /> {t("homework.pdfAdult")}
            </Button>
          </div>
        </div>

        <Card tone="lavender" className="p-4">
          <AdaptiveLoop compact active={loopStep} />
        </Card>

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-5">
            <Card className="space-y-5 border-[3px] border-brand-200 shadow-lift" lang={contentLang} dir={contentLang === "ar" ? "rtl" : "ltr"}>
              <p className="text-xs font-bold text-brand-600" lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
                {t("homework.adaptedVersion")}
              </p>
              <MathText as="p" text={exercise.instruction} className="text-xl font-bold leading-relaxed" />
              <AudioControls text={exercise.audio_script || exercise.instruction || ""} lang={contentLang} />
              {exercise.visual && (
                <div className="rounded-2xl bg-bg-sky border-2 border-sky-200 p-4 overflow-x-auto">
                  <MathVisual visual={exercise.visual as never} />
                </div>
              )}
              {!!exercise.steps?.length && (
                <ol className="space-y-2">
                  {exercise.steps.map((s, i) => (
                    <li key={i} className={cn("flex gap-3 rounded-2xl p-3 border", ["bg-bg-mint border-mint-200", "bg-bg-yellow border-sun-200", "bg-bg-peach border-peach-200", "bg-bg-pink border-candy-200"][i % 4])}>
                      <span className="grid place-items-center w-8 h-8 rounded-full bg-white text-ink text-sm font-extrabold shrink-0 border-2 border-ink/80">{i + 1}</span>
                      <MathText text={s} className="pt-0.5" />
                    </li>
                  ))}
                </ol>
              )}
            </Card>
            <div lang={locale} className="space-y-4">
              {exercise.adaptation_rationale && (
                <Card tone="mint" className="space-y-1.5">
                  <p className="font-bold text-mint-800">{t("homework.why")}</p>
                  <ForeignText text={exercise.adaptation_rationale} lang={contentLang} className="block text-sm" />
                </Card>
              )}
              <details className="rounded-2xl border border-line bg-white p-4 text-sm group">
                <summary className="font-bold cursor-pointer">{t("homework.adultCorrection")}</summary>
                <div className="pt-3 space-y-1.5">
                  <p>
                    <strong>{t("homework.expected")}</strong> <bdi dir="ltr">{exercise.expected_answer}</bdi>
                  </p>
                  <ForeignText text={exercise.correction_explanation} lang={contentLang} className="block text-ink-soft" />
                </div>
              </details>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <Card className="space-y-5">
              <div className="space-y-1">
                <h2 className="text-lg font-extrabold">{t("homework.confirmTitle")}</h2>
                <p className="text-sm text-ink-soft">{t("homework.confirmIntro")}</p>
              </div>
              <form onSubmit={submit} className="space-y-5">
                <fieldset>
                  <legend className="text-sm font-semibold mb-2">{t("homework.mode")}</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(["digital", "paper"] as const).map((m) => (
                      <ChoiceCard key={m} selected={completionMode === m} onClick={() => setCompletionMode(m)} className="py-2.5 text-center">
                        <span className="text-sm font-semibold">{t(`homework.mode_${m}`)}</span>
                      </ChoiceCard>
                    ))}
                  </div>
                </fieldset>
                <Input label={t("homework.childAnswer")} value={childAnswer} onChange={(e) => setChildAnswer(e.target.value)} dir="auto" />
                <label className="inline-flex items-center gap-2 text-sm text-brand-700 font-semibold cursor-pointer hover:underline">
                  <Camera className="h-4 w-4" aria-hidden="true" /> {t("homework.photo")}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handlePhotoUpload} />
                </label>
                {photoNote && <p className="text-xs text-ink-soft bg-surface rounded-xl px-3 py-2" dir="auto">{photoNote}</p>}
                <Select label={t("homework.observedResult")} value={isCorrect} onChange={(e) => setIsCorrect(e.target.value)}>
                  <option value="auto">{t("homework.resultAuto")}</option>
                  <option value="yes">{t("homework.resultYes")}</option>
                  <option value="no">{t("homework.resultNo")}</option>
                </Select>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold mb-2">{t("homework.assistance")}</legend>
                  {ASSISTANCE_IDS.map((id) => (
                    <label
                      key={id}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-xl border-2 text-sm cursor-pointer transition-colors",
                        assistance === id ? "border-brand-500 bg-brand-50 font-semibold" : "border-line hover:border-brand-200",
                      )}
                    >
                      <input type="radio" name="assistance" value={id} checked={assistance === id} onChange={() => setAssistance(id)} className="accent-brand-600 h-4 w-4" />
                      <span>{t(`homework.assist_${id}`)}</span>
                    </label>
                  ))}
                  <p className="text-xs text-ink-soft">{t("homework.assistNote")}</p>
                </fieldset>
                <Textarea
                  label={`${t("homework.observation")} (${t("common.optional")})`}
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                  placeholder={t("homework.observationPlaceholder")}
                />
                <Select label={t("common.contentLanguage")} value={nextLang} onChange={(e) => setNextLang(e.target.value as "fr" | "ar")}>
                  <option value="fr">{t("common.langName.fr")}</option>
                  <option value="ar">{t("common.langName.ar")}</option>
                </Select>
                <p className="text-xs text-ink-soft -mt-3">{t("homework.nextLangHint")}</p>
                <Button type="submit" size="lg" className="w-full" loading={busy}>
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> {t("homework.confirm")}
                </Button>
              </form>
            </Card>

            {result?.recommendation && (
              <div className="space-y-3" aria-live="polite">
                <RecommendationCard
                  rec={result.recommendation}
                  footer={
                    result.next_variant ? (
                      <div className="pt-3 border-t border-sun-200 space-y-2">
                        <p className="text-sm font-semibold">
                          {t("homework.nextReady")} <RepresentationBadge rep={result.next_variant.representation} />
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Link href={`/parent/homework/${result.next_variant.id}`}>
                            <Button size="sm">
                              {t("homework.openNext")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                            </Button>
                          </Link>
                          <Link href={`/child/homework/${result.next_variant.id}`}>
                            <Button size="sm" variant="secondary">
                              {t("homework.tryWithChild")}
                            </Button>
                          </Link>
                        </div>
                      </div>
                    ) : result.recommendation.requires_teacher_review ? null : (
                      <p className="text-xs text-ink-soft pt-2 border-t border-sun-200">{t("homework.noNext")}</p>
                    )
                  }
                />
                {result.next_variant?.representation && (
                  <p className="text-xs text-ink-soft">{t("homework.loopExplain", { rep: labels.rep(result.next_variant.representation) })}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={!!preview}
        onOpenChange={(o) => !o && setPreview(null)}
        title={t("homework.previewTitle")}
        size="xl"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setPreview(null)}>
              {t("common.close")}
            </Button>
            <Button onClick={() => preview && pdf(preview.kind)}>
              <Printer className="h-4 w-4" aria-hidden="true" /> {t("common.download")}
            </Button>
          </div>
        }
      >
        {preview && <iframe title={t("homework.previewTitle")} srcDoc={preview.html} className="w-full h-[65vh] rounded-xl border border-line bg-white" />}
      </Modal>
    </WorkspaceShell>
  );
}

export default function ParentHomeworkDetailPage() {
  return (
    <Suspense fallback={null}>
      <ParentHomeworkDetailInner />
    </Suspense>
  );
}
