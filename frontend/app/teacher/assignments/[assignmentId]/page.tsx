"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Edit3, Eye, FileText, Printer, RefreshCw, Send, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { SceneBackground } from "@/components/scenery";
import { Owl } from "@/components/illustrations";
import {
  AccommodationChips,
  Badge,
  Button,
  Card,
  ErrorState,
  ForeignText,
  MathText,
  Modal,
  PageSkeleton,
  ProvenanceBadge,
  RepresentationBadge,
  Segmented,
  Select,
  StatusBadge,
  Textarea,
  cn,
  useLabels,
} from "@/components/ui";
import { MathVisual, GuideCharacter } from "@/components/math-visuals";
import { apiFetch, downloadPdf } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

const REPS = ["diagram", "objects", "step_by_step", "accessible_text", "audio"] as const;

interface Check {
  name: string;
  passed: boolean;
  code?: string;
  params?: Record<string, string | number>;
  detail?: string;
}
interface Exercise {
  title?: string;
  instruction?: string;
  steps?: string[];
  visual?: Record<string, unknown> | null;
  expected_answer?: string;
  correction_explanation?: string;
  adaptation_rationale?: string;
  accommodations_applied?: string[];
  language?: "fr" | "ar";
}
interface Variant {
  id: string;
  child_id: string;
  status: string;
  version?: number;
  representation?: string;
  provenance?: string;
  content: Exercise;
  validation?: { web_boundary?: Check[] };
  child?: { pseudonym: string; avatar?: string; preferred_language?: "fr" | "ar" };
}
interface AssignmentDetail {
  assignment: { id: string; title: string; status: string; subject?: string; manual_text?: string; manual_correction?: string };
  items: { question: string; expected_answer?: string; correction_explanation?: string; learning_objective?: string }[];
  variants: Variant[];
}

export default function TeacherAssignmentComparisonPage() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const { t, has, locale } = useI18n();
  const labels = useLabels();
  const errorText = useErrorText();
  const [data, setData] = useState<AssignmentDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [activeId, setActiveId] = useState("");
  const [mobilePane, setMobilePane] = useState<"original" | "adapted">("adapted");
  const [editing, setEditing] = useState(false);
  const [editInstruction, setEditInstruction] = useState("");
  const [regenRep, setRegenRep] = useState<string>("");
  const [regenLang, setRegenLang] = useState<"fr" | "ar">(locale);
  const [busy, setBusy] = useState<string | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<AssignmentDetail>(`/api/assignments/${assignmentId}`);
      setData(res);
      setActiveId((cur) => (res.variants.some((v) => v.id === cur) ? cur : res.variants[0]?.id || ""));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [assignmentId]);

  useEffect(() => {
    load();
  }, [load]);

  const variants = data?.variants || [];
  const active = variants.find((v) => v.id === activeId) || variants[0];
  const exercise = active?.content;
  const original = data?.items?.[0];

  useEffect(() => {
    if (active) {
      setRegenRep(active.representation || "diagram");
      setRegenLang(active.content?.language || active.child?.preferred_language || locale);
      setEditing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  const regenerate = () =>
    run("regen", async () => {
      const updated = await apiFetch<Variant>(`/api/variants/${active!.id}/regenerate`, {
        method: "POST",
        json: { target_representation: regenRep || null, target_language: regenLang },
      });
      setActiveId(updated.id);
      await load();
      toast.success(t("compare.regenerated"));
    });

  const saveEdit = () =>
    run("edit", async () => {
      if (!editInstruction.trim()) throw Object.assign(new Error("required"), { code: "validation_error" });
      await apiFetch(`/api/variants/${active!.id}`, { method: "PATCH", json: { instruction: editInstruction.trim() } });
      setEditing(false);
      await load();
      toast.success(t("common.saved"));
    });

  const approve = (id: string) =>
    run("approve", async () => {
      await apiFetch(`/api/variants/${id}/approve`, { method: "POST" });
      await load();
      toast.success(t("compare.approved"));
    });

  const publish = () =>
    run("publish", async () => {
      const res = await apiFetch<{ published_variant_ids: string[] }>(`/api/assignments/${assignmentId}/publish`, { method: "POST" });
      await load();
      toast.success(t("compare.published", { count: res.published_variant_ids.length }));
    });

  const openPreview = (id: string) =>
    run("preview", async () => {
      setPreviewHtml(await apiFetch<string>(`/api/variants/${id}/print?kind=worksheet`));
    });

  const checkText = (c: Check) => {
    const k = c.code ? `compare.check.${c.code.replace(/^chk\./, "")}` : "";
    return k && has(k) ? t(k, c.params) : c.detail || c.name;
  };

  if (failed)
    return (
      <WorkspaceShell role="teacher">
        <ErrorState onRetry={load} />
      </WorkspaceShell>
    );
  if (!data)
    return (
      <WorkspaceShell role="teacher">
        <PageSkeleton />
      </WorkspaceShell>
    );

  const approvedCount = variants.filter((v) => ["approved", "published"].includes(v.status)).length;
  const contentLang = exercise?.language || "fr";
  const isPublished = data.assignment.status === "published";

  // The teacher's original keeps its own direction (it is never translated).
  const origText = `${original?.question || data.assignment.manual_text || ""} ${original?.correction_explanation || ""}`;
  const origLang: "fr" | "ar" = /[\u0600-\u06FF]/.test(origText) ? "ar" : "fr";
  const origDir = origLang === "ar" ? "rtl" : "ltr";

  const originalPane = (
    <Card className="h-full space-y-4 bg-white border-2 border-line-strong shadow-soft" aria-labelledby="orig-title">
      <div className="flex items-center justify-between gap-2 -mx-5 -mt-5 px-5 py-3 rounded-t-[var(--radius-card)] bg-[#F4F3F7] border-b border-line">
        <h2 id="orig-title" className="flex items-center gap-2 font-extrabold">
          <span className="grid place-items-center w-8 h-8 rounded-xl bg-white border border-line">
            <FileText className="h-[18px] w-[18px] text-ink-soft" aria-hidden="true" />
          </span>
          {t("compare.original")}
        </h2>
        <Badge tone="neutral">{t("compare.unchanged")}</Badge>
      </div>
      <div lang={origLang} dir={origDir} className="rounded-2xl border border-dashed border-line-strong bg-[repeating-linear-gradient(180deg,#fff_0_31px,#EFEDF4_31px_32px)] px-4 py-3">
        <MathText as="p" text={original?.question || data.assignment.manual_text} className="text-lg font-semibold leading-[32px]" />
      </div>
      {original?.learning_objective && (
        <p className="text-sm text-ink-soft">
          {t("parent.objective")} <ForeignText text={original.learning_objective} lang={origLang} />
        </p>
      )}
      <div className="rounded-2xl bg-[#F8F7FB] border border-line p-4 text-sm space-y-1">
        <p className="font-bold">{t("compare.teacherCorrection")}</p>
        <div lang={origLang} dir={origDir}>
          <MathText text={original?.correction_explanation || data.assignment.manual_correction} />
        </div>
        {original?.expected_answer && (
          <p>
            {t("homework.expected")} <bdi dir="ltr" className="font-bold">{original.expected_answer}</bdi>
          </p>
        )}
      </div>
    </Card>
  );

  const adaptedPane = active && exercise && (
    <Card className="relative h-full space-y-5 border-[3px] border-brand-300 shadow-lift overflow-hidden" aria-labelledby="adapted-title">
      <div className="decor pointer-events-none absolute -top-16 -end-16 w-48 h-48 rounded-full bg-bg-yellow" aria-hidden="true" />
      <div className="relative flex flex-wrap items-center justify-between gap-2 -mx-5 -mt-5 px-5 py-3 bg-[linear-gradient(110deg,#F3EDFF,#FDEBF5)] border-b border-brand-200">
        <h2 id="adapted-title" className="flex items-center gap-2 font-extrabold text-brand-800">
          <span className="grid place-items-center w-10 h-10 rounded-2xl bg-white shadow-soft">
            <GuideCharacter avatar={active.child?.avatar} size={32} />
          </span>
          {t("compare.adaptedFor", { name: active.child?.pseudonym || "" })}
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <RepresentationBadge rep={active.representation} />
          <Badge tone="neutral">{t(`common.langName.${contentLang}`)}</Badge>
          <StatusBadge status={active.status} />
          <ProvenanceBadge provenance={active.provenance} />
          {active.version && <span className="text-xs text-ink-faint">v{active.version}</span>}
        </div>
      </div>

      <div lang={contentLang} dir={contentLang === "ar" ? "rtl" : "ltr"} className="relative space-y-4">
        {editing ? (
          <Textarea aria-label={t("compare.editInstruction")} value={editInstruction} onChange={(e) => setEditInstruction(e.target.value)} className="text-lg" />
        ) : (
          <div className="flex items-start gap-3 rounded-2xl bg-bg-lavender border-2 border-brand-200 p-4">
            <Owl size={52} mood="explaining" className="decor shrink-0" />
            <MathText as="p" text={exercise.instruction} className="text-lg font-bold leading-relaxed" />
          </div>
        )}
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
      </div>

      <div className="relative grid sm:grid-cols-2 gap-3 text-sm">
        <div className="rounded-2xl bg-bg-mint border-2 border-mint-200 p-4 space-y-1.5">
          <p className="font-extrabold text-mint-800 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> {t("homework.why")}
          </p>
          <ForeignText text={exercise.adaptation_rationale} lang={contentLang} className="block" />
          <AccommodationChips items={exercise.accommodations_applied} />
        </div>
        <div className="rounded-2xl bg-white border-2 border-line p-4 space-y-1">
          <p className="font-extrabold flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" /> {t("compare.answerKept")}
          </p>
          <p>
            <bdi dir="ltr" className="text-xl font-extrabold">{exercise.expected_answer}</bdi>
          </p>
          <ForeignText text={exercise.correction_explanation} lang={contentLang} className="block text-ink-soft" />
        </div>
      </div>

      {!!active.validation?.web_boundary?.length && (
        <details className="rounded-2xl border border-line p-4 text-sm" open={active.validation.web_boundary.some((c) => !c.passed)}>
          <summary className="font-bold cursor-pointer flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" /> {t("compare.checks")} ({active.validation.web_boundary.filter((c) => c.passed).length}/{active.validation.web_boundary.length})
          </summary>
          <ul className="mt-3 space-y-1.5">
            {active.validation.web_boundary.map((c, i) => (
              <li key={i} className="flex items-start gap-2">
                {c.passed ? <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" aria-label={t("compare.passed")} /> : <XCircle className="h-4 w-4 text-danger shrink-0 mt-0.5" aria-label={t("compare.failed")} />}
                <span>{checkText(c)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {!isPublished && active.status !== "published" && (
        <div className="space-y-3 pt-4 border-t border-line">
          <div className="flex flex-wrap gap-2">
            {editing ? (
              <>
                <Button onClick={saveEdit} loading={busy === "edit"}>
                  {t("common.save")}
                </Button>
                <Button variant="outline" onClick={() => setEditing(false)}>
                  {t("common.cancel")}
                </Button>
              </>
            ) : (
              <>
                {active.status !== "approved" && (
                  <Button onClick={() => approve(active.id)} loading={busy === "approve"}>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {t("compare.approve")}
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditInstruction(exercise.instruction || "");
                    setEditing(true);
                  }}
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" /> {t("common.edit")}
                </Button>
                <Button variant="outline" onClick={() => openPreview(active.id)} loading={busy === "preview"}>
                  <Eye className="h-4 w-4" aria-hidden="true" /> {t("homework.previewA4")}
                </Button>
                <Button variant="ghost" onClick={() => downloadPdf(active.id, "worksheet").catch((e) => toast.error(errorText(e)))}>
                  <Printer className="h-4 w-4" aria-hidden="true" /> PDF
                </Button>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-bg-lavender border border-brand-200 p-4">
            <div className="min-w-[180px] flex-1">
              <Select label={t("compare.otherRepresentation")} value={regenRep} onChange={(e) => setRegenRep(e.target.value)}>
                {REPS.map((r) => (
                  <option key={r} value={r}>
                    {labels.rep(r)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="min-w-[140px]">
              <Select label={t("common.contentLanguage")} value={regenLang} onChange={(e) => setRegenLang(e.target.value as "fr" | "ar")}>
                <option value="fr">{t("common.langName.fr")}</option>
                <option value="ar">{t("common.langName.ar")}</option>
              </Select>
            </div>
            <Button variant="soft" onClick={regenerate} loading={busy === "regen"}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> {t("compare.regenerate")}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );

  return (
    <WorkspaceShell role="teacher">
      <div className="space-y-6">
        <div className="relative isolate overflow-hidden flex flex-wrap items-center justify-between gap-4 rounded-[2rem] border border-white p-6 shadow-soft">
          <SceneBackground variant="lavender" hills={false} />
          <div className="relative space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={data.assignment.status} />
              {!isPublished && <Badge tone="purple">{t("onboarding.stepOf", { step: 5, total: 5 })} · {t("assign.step.publish")}</Badge>}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">
              <ForeignText text={data.assignment.title} />
            </h1>
            <p className="text-ink-soft">{t("compare.intro")}</p>
          </div>
          <Card className="relative p-4 flex items-center gap-4 border-white">
            <div>
              <p className="text-sm font-bold">{t("compare.approvedCount", { count: approvedCount, total: variants.length })}</p>
              <p className="text-xs text-ink-soft">{t("compare.publishHint")}</p>
            </div>
            <Button onClick={publish} loading={busy === "publish"} disabled={approvedCount === 0 || isPublished}>
              <Send className="h-4 w-4 rtl-flip" aria-hidden="true" /> {isPublished ? t("common.status.published") : t("compare.publish")}
            </Button>
          </Card>
        </div>

        {/* One chip per student version */}
        <div className="flex flex-wrap gap-2.5" role="tablist" aria-label={t("compare.versionsAria")}>
          {variants.map((v, vi) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={v.id === active?.id}
              onClick={() => setActiveId(v.id)}
              className={cn(
                "flex items-center gap-2 rounded-2xl border-[3px] px-3 py-2 text-sm font-bold cursor-pointer transition-all",
                v.id === active?.id
                  ? "border-brand-600 bg-brand-600 text-white shadow-lift"
                  : cn("border-white shadow-soft hover:-translate-y-0.5", ["bg-bg-peach", "bg-bg-mint", "bg-bg-sky", "bg-bg-yellow", "bg-bg-pink"][vi % 5]),
              )}
            >
              <span className="grid place-items-center w-8 h-8 rounded-xl bg-white">
                <GuideCharacter avatar={v.child?.avatar} size={26} />
              </span>
              {v.child?.pseudonym}
              <span className={cn("font-semibold", v.id === active?.id ? "text-white/85" : "text-ink-soft")}>· {labels.rep(v.representation)}</span>
              {["approved", "published"].includes(v.status) && <CheckCircle2 className="h-4 w-4 text-success" aria-label={t("common.status.approved")} />}
            </button>
          ))}
        </div>

        {/* Mobile: tabs; desktop: side by side */}
        <div className="lg:hidden">
          <Segmented
            label={t("compare.viewAria")}
            value={mobilePane}
            onChange={setMobilePane}
            options={[
              { id: "original", label: t("compare.original") },
              { id: "adapted", label: t("compare.adapted") },
            ]}
          />
        </div>
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <div className={cn(mobilePane === "original" ? "block" : "hidden", "lg:block")}>{originalPane}</div>
          <div className={cn(mobilePane === "adapted" ? "block" : "hidden", "lg:block")}>{adaptedPane}</div>
        </div>
      </div>

      <Modal
        open={!!previewHtml}
        onOpenChange={(o) => !o && setPreviewHtml(null)}
        title={t("homework.previewTitle")}
        size="xl"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPreviewHtml(null)}>
              {t("common.close")}
            </Button>
            {active && (
              <Button onClick={() => downloadPdf(active.id, "worksheet").catch((e) => toast.error(errorText(e)))}>
                <Printer className="h-4 w-4" aria-hidden="true" /> {t("common.download")}
              </Button>
            )}
          </div>
        }
      >
        {previewHtml && <iframe title={t("homework.previewTitle")} srcDoc={previewHtml} className="w-full h-[65vh] rounded-xl border border-line bg-white" />}
      </Modal>
    </WorkspaceShell>
  );
}
