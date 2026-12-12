"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, FileUp, Loader2, Sparkles, Upload } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { AccommodationChips, Badge, Button, Card, ChoiceCard, EmptyState, Input, ProvenanceBadge, Select, Textarea, cn, useLabels } from "@/components/ui";
import { GuideCharacter } from "@/components/math-visuals";
import { Owl } from "@/components/illustrations";
import { apiFetch, apiUpload } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

interface Room {
  id: string;
  name: string;
}
interface Student {
  id: string;
  pseudonym: string;
  avatar?: string;
  preferred_language?: "fr" | "ar";
  accommodations?: string[];
}
interface Item {
  question: string;
  expected_answer?: string;
  correction_explanation?: string;
  concept_id?: string;
  learning_objective?: string;
  difficulty?: number | string;
}

const STEP_KEYS = ["upload", "review", "students", "generate", "publish"] as const;
const CONCEPT_CHOICES = ["fraction_of_quantity", "fraction_meaning", "division_sharing", "equal_parts", "unit_fraction", "fraction_representation"];
type Stage = "uploading" | "analyzing" | "saving" | "generating" | null;

function Stepper({ step }: { step: number }) {
  const { t } = useI18n();
  return (
    <ol className="grid grid-cols-5 gap-2" aria-label={t("assign.stepsAria")}>
      {STEP_KEYS.map((k, i) => {
        const n = i + 1;
        const done = n < step;
        const active = n === step;
        return (
          <li key={k} aria-current={active ? "step" : undefined} className="space-y-2">
            <div className={cn("h-2 rounded-full", done ? "bg-mint-500" : active ? "bg-brand-600" : "bg-line")} />
            <p className={cn("text-xs font-semibold hidden sm:flex items-center gap-1", active ? "text-ink" : "text-ink-soft")}>
              {done && <Check className="h-3.5 w-3.5 text-mint-700" aria-hidden="true" />}
              {n}. {t(`assign.step.${k}`)}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function StageMessage({ stage, count }: { stage: Stage; count?: number }) {
  const { t } = useI18n();
  if (!stage) return null;
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-4 rounded-2xl bg-brand-50 border border-brand-200 p-4">
      <Owl size={56} mood="thinking" className="decor shrink-0 motion-safe:animate-float" />
      <div className="flex-1">
        <p className="font-bold text-brand-800 flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {t(`assign.stage.${stage}`, { count: count ?? 0 })}
        </p>
        <p className="text-sm text-ink-soft">{t("assign.stageHint")}</p>
      </div>
    </div>
  );
}

export default function NewAssignmentWorkflowPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const labels = useLabels();
  const errorText = useErrorText();
  const [step, setStep] = useState(1);
  const [stage, setStage] = useState<Stage>(null);
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [classroomId, setClassroomId] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [contentLang, setContentLang] = useState<"child" | "fr" | "ar">("child");

  // Demo-friendly prefill in the interface language (the teacher's original stays exactly as typed).
  const [title, setTitle] = useState(() => t("assign.demoTitle"));
  const [dueDate, setDueDate] = useState("");
  const [manualText, setManualText] = useState(() => t("assign.demoText"));
  const [manualCorrection, setManualCorrection] = useState("12 ÷ 4 = 3 ; 3 × 3 = 9");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [correctionFile, setCorrectionFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [assignmentId, setAssignmentId] = useState<string | null>(null);
  const [extractionProv, setExtractionProv] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    apiFetch<Room[]>("/api/classrooms")
      .then((r) => {
        setRooms(r);
        if (r.length) setClassroomId(r[0].id);
      })
      .catch(() => setRooms([]));
  }, []);

  useEffect(() => {
    if (!classroomId) return;
    apiFetch<{ students: Student[] }>(`/api/classrooms/${classroomId}`).then((d) => {
      setStudents(d.students || []);
      setSelectedIds((d.students || []).map((s) => s.id));
    });
  }, [classroomId]);

  const busy = stage !== null;

  const uploadAndExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = t("errors.required");
    if (!sourceFile && !manualText.trim()) errs.source = t("errors.missing_source");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      setStage("uploading");
      const fd = new FormData();
      fd.append("classroom_id", classroomId);
      fd.append("title", title.trim());
      fd.append("subject", "Mathématiques");
      if (dueDate) fd.append("due_date", dueDate);
      if (manualText.trim()) fd.append("manual_text", manualText.trim());
      if (manualCorrection.trim()) fd.append("manual_correction", manualCorrection.trim());
      if (sourceFile) fd.append("source_file", sourceFile);
      if (correctionFile) fd.append("correction_file", correctionFile);
      const created = await apiUpload<{ id: string }>("/api/assignments", fd);
      setAssignmentId(created.id);
      setStage("analyzing");
      const ext = await apiFetch<{ items: Item[]; warnings?: string[]; provenance?: string }>(`/api/assignments/${created.id}/extract`, { method: "POST" });
      setItems(ext.items?.length ? ext.items : [{ question: manualText.trim(), expected_answer: "" }]);
      setWarnings(ext.warnings || []);
      setExtractionProv(ext.provenance || null);
      setStep(2);
      toast.success(t("assign.extracted"));
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setStage(null);
    }
  };

  const verify = async () => {
    if (!assignmentId) return;
    const missing = items.findIndex((it) => !String(it.expected_answer || "").trim());
    if (missing >= 0) {
      setErrors({ [`answer-${missing}`]: t("assign.answerRequired") });
      return;
    }
    setErrors({});
    try {
      setStage("saving");
      await apiFetch(`/api/assignments/${assignmentId}/verify`, {
        method: "POST",
        json: {
          title,
          items: items.map((it) => ({
            question: it.question,
            expected_answer: String(it.expected_answer),
            correction_explanation: it.correction_explanation || manualCorrection,
            concept_id: it.concept_id || "fraction_of_quantity",
            learning_objective: it.learning_objective || t("assign.defaultObjective"),
            difficulty: Number(it.difficulty || 2),
          })),
        },
      });
      setStep(3);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setStage(null);
    }
  };

  const generate = async () => {
    if (!assignmentId) return;
    if (!selectedIds.length) {
      setErrors({ students: t("assign.selectOne") });
      return;
    }
    setErrors({});
    setStep(4);
    try {
      setStage("generating");
      await apiFetch(`/api/assignments/${assignmentId}/generate`, {
        method: "POST",
        json: { child_ids: selectedIds, ...(contentLang === "child" ? {} : { target_language: contentLang }) },
      });
      toast.success(t("assign.generated", { count: selectedIds.length }));
      router.push(`/teacher/assignments/${assignmentId}`);
    } catch (err) {
      toast.error(errorText(err));
      setStep(3);
    } finally {
      setStage(null);
    }
  };

  const updateItem = (idx: number, field: keyof Item, value: string) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));

  return (
    <WorkspaceShell role="teacher">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <Owl size={64} mood="explaining" className="decor" />
          <div>
            <Badge tone="purple">{t("onboarding.stepOf", { step, total: 5 })}</Badge>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">{t("assign.newTitle")}</h1>
          </div>
        </div>
        <Stepper step={step} />
        <StageMessage stage={stage} count={selectedIds.length} />

        {rooms && rooms.length === 0 ? (
          <EmptyState illustration="classroom" title={t("assign.noClassTitle")} description={t("assign.noClassBody")} action={<Button onClick={() => router.push("/teacher/classes")}>{t("classes.create")}</Button>} />
        ) : (
          <>
            {step === 1 && (
              <Card className="p-6 sm:p-8">
                <form onSubmit={uploadAndExtract} className="space-y-6" noValidate>
                  <div className="grid sm:grid-cols-3 gap-4">
                    <Select label={t("assign.classroom")} value={classroomId} onChange={(e) => setClassroomId(e.target.value)}>
                      {(rooms || []).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </Select>
                    <Input label={t("assign.title")} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} dir="auto" />
                    <Input label={t("assign.dueDate")} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    {[
                      { file: sourceFile, set: setSourceFile, k: "sourceFile" },
                      { file: correctionFile, set: setCorrectionFile, k: "correctionFile" },
                    ].map(({ file, set, k }) => (
                      <label
                        key={k}
                        className={cn(
                          "flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors",
                          file ? "border-mint-500 bg-mint-50" : "border-line-strong bg-surface hover:border-brand-400",
                        )}
                      >
                        {file ? <Check className="h-7 w-7 text-mint-700" aria-hidden="true" /> : <Upload className="h-7 w-7 text-brand-500" aria-hidden="true" />}
                        <span className="font-bold">{t(`assign.${k}`)}</span>
                        <span className="text-xs text-ink-soft">{file ? file.name : t("assign.fileTypes")}</span>
                        <input type="file" accept=".pdf,.txt,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => set(e.target.files?.[0] || null)} />
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 text-sm text-ink-faint">
                    <span className="h-px flex-1 bg-line" /> {t("assign.or")} <span className="h-px flex-1 bg-line" />
                  </div>
                  <Textarea label={t("assign.manualText")} value={manualText} onChange={(e) => setManualText(e.target.value)} error={errors.source} dir="auto" />
                  <Textarea label={t("assign.manualCorrection")} value={manualCorrection} onChange={(e) => setManualCorrection(e.target.value)} dir="auto" />
                  <div className="flex justify-end">
                    <Button type="submit" size="lg" loading={busy}>
                      <FileUp className="h-5 w-5" aria-hidden="true" /> {t("assign.uploadCta")}
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {step === 2 && (
              <Card className="p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-extrabold">{t("assign.reviewTitle")}</h2>
                    <p className="text-sm text-ink-soft">{t("assign.reviewIntro")}</p>
                  </div>
                  <ProvenanceBadge provenance={extractionProv} />
                </div>
                {warnings.length > 0 && (
                  <div className="rounded-2xl bg-sun-50 border border-sun-300 p-4 space-y-1.5">
                    {warnings.map((w, i) => (
                      <p key={i} className="text-sm flex gap-2" dir="auto">
                        <AlertTriangle className="h-4 w-4 text-sun-700 shrink-0 mt-0.5" aria-hidden="true" /> {w}
                      </p>
                    ))}
                  </div>
                )}
                {items.map((it, i) => (
                  <div key={i} className="rounded-2xl border border-line p-5 space-y-4">
                    <Badge tone="purple">{t("assign.question", { n: i + 1 })}</Badge>
                    <Textarea label={t("assign.extractedText")} value={it.question} onChange={(e) => updateItem(i, "question", e.target.value)} dir="auto" />
                    <div className="grid sm:grid-cols-3 gap-4">
                      <Input label={`${t("assign.expectedAnswer")} *`} value={String(it.expected_answer || "")} onChange={(e) => updateItem(i, "expected_answer", e.target.value)} error={errors[`answer-${i}`]} dir="ltr" />
                      <Select label={t("assign.concept")} value={it.concept_id || "fraction_of_quantity"} onChange={(e) => updateItem(i, "concept_id", e.target.value)}>
                        {CONCEPT_CHOICES.map((c) => (
                          <option key={c} value={c}>
                            {labels.concept(c)}
                          </option>
                        ))}
                      </Select>
                      <Select label={t("assign.difficulty")} value={String(it.difficulty || 2)} onChange={(e) => updateItem(i, "difficulty", e.target.value)}>
                        {[1, 2, 3, 4, 5].map((d) => (
                          <option key={d} value={d}>
                            {t(`assign.level${d}`)}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <Input label={t("assign.objective")} value={it.learning_objective || ""} onChange={(e) => updateItem(i, "learning_objective", e.target.value)} placeholder={t("assign.defaultObjective")} dir="auto" />
                  </div>
                ))}
                <div className="flex justify-between gap-3">
                  <Button variant="outline" onClick={() => setStep(1)} disabled={busy}>
                    <ArrowLeft className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("common.back")}
                  </Button>
                  <Button size="lg" onClick={verify} loading={busy}>
                    {t("assign.confirmExtraction")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            )}

            {(step === 3 || step === 4) && (
              <Card className="p-6 sm:p-8 space-y-6">
                <div>
                  <h2 className="text-xl font-extrabold">{t("assign.studentsTitle")}</h2>
                  <p className="text-sm text-ink-soft">{t("assign.studentsIntro")}</p>
                </div>
                {students.length === 0 ? (
                  <EmptyState illustration="connect" title={t("classes.noStudentsTitle")} description={t("classes.noStudentsBody")} />
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold">{t("assign.selectedCount", { count: selectedIds.length })}</p>
                      <Button variant="ghost" size="sm" onClick={() => setSelectedIds(selectedIds.length === students.length ? [] : students.map((s) => s.id))}>
                        {selectedIds.length === students.length ? t("assign.selectNone") : t("assign.selectAll")}
                      </Button>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {students.map((s) => {
                        const on = selectedIds.includes(s.id);
                        return (
                          <ChoiceCard key={s.id} selected={on} onClick={() => setSelectedIds(on ? selectedIds.filter((x) => x !== s.id) : [...selectedIds, s.id])}>
                            <span className="flex items-center gap-3 mb-2">
                              <GuideCharacter avatar={s.avatar} size={36} />
                              <span className="font-bold">{s.pseudonym}</span>
                            </span>
                            <AccommodationChips items={s.accommodations} />
                          </ChoiceCard>
                        );
                      })}
                    </div>
                    {errors.students && (
                      <p role="alert" className="text-sm text-danger font-semibold">
                        {errors.students}
                      </p>
                    )}
                  </>
                )}
                <div className="max-w-sm">
                  <Select label={t("common.contentLanguage")} value={contentLang} onChange={(e) => setContentLang(e.target.value as typeof contentLang)}>
                    <option value="child">{t("assign.langChild")}</option>
                    <option value="fr">{t("common.langName.fr")}</option>
                    <option value="ar">{t("common.langName.ar")}</option>
                  </Select>
                  <p className="text-xs text-ink-soft mt-1.5">{t("common.contentLanguageHint")}</p>
                </div>
                <div className="flex justify-between gap-3">
                  <Button variant="outline" onClick={() => setStep(2)} disabled={busy}>
                    <ArrowLeft className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("common.back")}
                  </Button>
                  <Button size="lg" onClick={generate} loading={busy} disabled={!students.length}>
                    <Sparkles className="h-5 w-5" aria-hidden="true" /> {t("assign.generateCta", { count: selectedIds.length })}
                  </Button>
                </div>
              </Card>
            )}
          </>
        )}
        <p className="text-xs text-ink-soft text-center">{t("assign.reviewNote", { lang: t(`common.langName.${locale}`) })}</p>
      </div>
    </WorkspaceShell>
  );
}
