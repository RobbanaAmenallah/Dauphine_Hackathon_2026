"use client";

/**
 * Parent results dashboard of the initial educational assessment.
 * Everything shown is computed from stored observations (counts, never scores) and every
 * statement shows its source. No radar chart, no ranking, no comparison with other children.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, Download, Eye, FileText, Heart, Home, KeyRound, Lightbulb, ListChecks, NotebookPen, Printer, School, Share2, Sparkles, Target, X } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Button, Card, EmptyState, InfoNote, Modal, PageSkeleton, SectionTitle, Textarea, cn } from "@/components/ui";
import { Owl } from "@/components/illustrations";
import { WorldEmblem, type WorldId } from "@/components/assessment/art";
import { API_BASE, apiFetch, authHeaders } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

type Bi = { fr: string; ar: string };
interface Stmt { code: string; text: Bi; source: string; evidence_ids: string[]; evidence_text?: Bi }
interface Reco { code: string; text: Bi; evidence_text: Bi; limitation: Bi; source: string; evidence_ids: string[]; edited_by?: string }
interface Objective { code: string; text: Bi; activity: Bi; accommodation: Bi; follow_up: Bi; parent_role: Bi; teacher_role: Bi; evidence_text: Bi }
interface Coverage { world: WorldId; label: Bi; world_title: Bi; activities: number; valid: number; independent_successes: number; assisted: number; skipped: number; not_assessed: number; explored: string }
interface FormatObs { format: string; source: string; comparable_activities: number; independent_successes: number; assisted_attempts: number; unsuccessful: number; skipped: number; not_assessed: number; limitation: Bi }
interface ObsIdx { id: string; world: WorldId; game: string; format: string; difficulty: number; status: string; is_correct: boolean | null }
interface Profile {
  child: { pseudonym: string; age?: number; grade?: string };
  assessment: { completed_at?: string; started_at?: string; active_minutes?: number; display_mode?: string };
  coverage: Coverage[]; status_counts: Record<string, number>; strengths: Stmt[]; difficulties: Stmt[]; helpful_accommodations: Stmt[];
  format_observations: FormatObs[]; preferences: Stmt[]; objectives: Objective[]; recommendations: { home: Reco[]; school: Reco[] };
  not_assessed: Stmt[]; limitations: Stmt[]; observation_index: ObsIdx[]; ai_summary?: { fr?: string; ar?: string } | null;
  adaptation_hints: { suggested_representation?: string | null; evidence_strength: string }; homework_observations?: number;
  review?: { parent_validated_at?: string };
}
interface LP {
  baseline: { id: string; profile: Profile; created_at: string } | null;
  current: { id: string; version: number; profile: Profile } | null;
  reports: { id: string; report_type: string; language: string; version_label: string; created_at: string }[];
  sharing: { share_teacher_summary: boolean; sections: string[] };
}
const SECTIONS = ["context", "strengths", "objectives", "accommodations", "representations", "assistance", "classroom"];

export default function ResultsPage() {
  const { childId } = useParams<{ childId: string }>();
  const { t, locale, formatDate } = useI18n();
  const errorText = useErrorText();
  const [lp, setLp] = useState<LP | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [obsOpen, setObsOpen] = useState(false);
  const [obsText, setObsText] = useState("");
  const [invite, setInvite] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ aud: "home" | "school"; code: string; text: string } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const L = (b?: Bi | null) => (b ? b[locale] || b.fr : "");

  const load = useCallback(async () => {
    try {
      setLp(await apiFetch<LP>(`/api/initial-assessment/children/${childId}/learning-profile`));
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [childId, errorText]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
  }, [load]);

  const download = async (type: "parent_full" | "teacher_summary", lang: "fr" | "ar") => {
    setBusy(`${type}-${lang}`);
    try {
      const rep = await apiFetch<{ id: string; version_label: string }>(`/api/initial-assessment/children/${childId}/reports`, { method: "POST", json: { report_type: type, language: lang } });
      const res = await fetch(`${API_BASE}/api/initial-assessment/reports/${rep.id}/pdf`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`http_${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `${rep.version_label}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(t("results.downloaded"));
      void load();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(null);
    }
  };
  const openPreview = async (type: "parent_full" | "teacher_summary", lang: "fr" | "ar") => {
    try {
      const res = await fetch(`${API_BASE}/api/initial-assessment/children/${childId}/report-preview?report_type=${type}&language=${lang}`, { headers: authHeaders() });
      if (!res.ok) throw new Error(`http_${res.status}`);
      setPreview(await res.text());
    } catch (err) {
      toast.error(errorText(err));
    }
  };
  const share = async (patch: Partial<LP["sharing"]>) => {
    if (!lp) return;
    const next = { ...lp.sharing, ...patch };
    try {
      await apiFetch(`/api/initial-assessment/children/${childId}/report-sharing`, { method: "PUT", json: { share_teacher_summary: next.share_teacher_summary, sections: next.sections } });
      setLp({ ...lp, sharing: next });
      toast.success(t("results.sharingSaved"));
    } catch (err) {
      toast.error(errorText(err));
    }
  };
  const review = async (aud: "home" | "school", code: string, status: "accepted" | "edited" | "dismissed", text?: string) => {
    try {
      await apiFetch(`/api/initial-assessment/children/${childId}/learning-profile/review`, { method: "POST", json: { edits: [{ audience: aud, code, status, text }], validate_profile: true } });
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(errorText(err));
    }
  };
  const addObservation = async () => {
    try {
      await apiFetch(`/api/observations`, { method: "POST", json: { child_id: childId, content: obsText, context: "home", shared: false } });
      setObsOpen(false);
      setObsText("");
      toast.success(t("results.obsSaved"));
    } catch (err) {
      toast.error(errorText(err));
    }
  };
  const makeInvite = async () => {
    try {
      const inv = await apiFetch<{ code: string }>(`/api/invitations`, { method: "POST", json: { child_id: childId } });
      setInvite(inv.code);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  if (loading) return <WorkspaceShell role="parent"><PageSkeleton /></WorkspaceShell>;
  const p = lp?.baseline?.profile;
  if (!p) {
    return (
      <WorkspaceShell role="parent">
        <EmptyState title={t("results.emptyTitle")} description={t("results.emptyBody")} action={<Link href={`/child/assessment/${childId}`}><Button variant="sun">{t("results.startAdventure")}</Button></Link>} />
      </WorkspaceShell>
    );
  }
  const cur = lp?.current?.profile || p;
  const sc = p.status_counts || {};
  const completed = Object.entries(sc).filter(([k]) => k.startsWith("completed") || k === "answer_supplied_by_adult").reduce((s, [, v]) => s + v, 0);
  const skipped = (sc.skipped || 0) + (sc.not_completed || 0) + (sc.not_assessed || 0) + (sc.not_applicable || 0);
  const maxAct = Math.max(1, ...p.coverage.map((c) => c.activities));
  const src = (s: string) => <Badge tone={s === "observed" ? "sage" : s === "parent_reported" ? "peach" : s === "ai_suggestion" ? "purple" : "neutral"}>{t(`results.src_${s}`)}</Badge>;
  const unsucc = (w: string) => p.observation_index.filter((o) => o.world === w && o.is_correct === false && !["skipped", "not_completed", "not_assessed", "not_applicable"].includes(o.status)).length;

  return (
    <WorkspaceShell role="parent">
      <div className="space-y-8">
        {/* ---------------- overview */}
        <Card tone="lavender" className="relative overflow-hidden flex flex-wrap items-center gap-6">
          <Owl size={110} mood="celebrating" />
          <div className="flex-1 min-w-[260px] space-y-2">
            <p className="text-sm font-bold text-brand-700">{t("results.eyebrow")}</p>
            <h1 className="text-3xl font-extrabold">{t("results.title", { name: p.child.pseudonym })}</h1>
            <p className="text-ink-soft">{t("results.subtitle", { date: formatDate(p.assessment.completed_at || p.assessment.started_at), n: completed })}</p>
            <div className="flex flex-wrap gap-2">
              <Badge tone="sage">{t("results.completedN", { n: completed })}</Badge>
              <Badge tone="neutral">{t("results.skippedN", { n: skipped })}</Badge>
              <Badge tone="sky">{t("results.minutes", { n: p.assessment.active_minutes || 0 })}</Badge>
              {cur.homework_observations ? <Badge tone="purple">{t("results.homeworkN", { n: cur.homework_observations })}</Badge> : null}
            </div>
          </div>
          <div className="flex flex-col gap-2 min-w-[230px]">
            <Button onClick={() => download("parent_full", locale)} loading={busy === `parent_full-${locale}`}><Download className="h-4 w-4" aria-hidden="true" /> {t("results.downloadFull")}</Button>
            <Button variant="outline" onClick={() => download("parent_full", locale === "fr" ? "ar" : "fr")} loading={busy === `parent_full-${locale === "fr" ? "ar" : "fr"}`}>
              <Download className="h-4 w-4" aria-hidden="true" /> {t(locale === "fr" ? "results.downloadAr" : "results.downloadFr")}
            </Button>
            <Button variant="soft" onClick={() => openPreview("parent_full", locale)}><Eye className="h-4 w-4" aria-hidden="true" /> {t("results.preview")}</Button>
          </div>
        </Card>
        <InfoNote tone="sky">{t("results.disclaimer")}</InfoNote>

        {/* ---------------- timeline */}
        <section className="space-y-3">
          <SectionTitle icon={<ListChecks className="h-5 w-5" />}>{t("results.timeline")}</SectionTitle>
          <ol className="flex gap-2 overflow-x-auto pb-2">
            {p.observation_index.map((o, i) => (
              <li key={o.id} className="shrink-0 w-36 rounded-2xl border border-line bg-white p-2 text-center">
                <WorldEmblem world={o.world} size={56} />
                <p className="text-xs font-bold leading-tight">{i + 1}. {t(`adventure.game_${o.game}`)}</p>
                {o.format !== "game" && <p className="text-[11px] text-ink-soft">{t(`results.fmt_${o.format}`)}</p>}
                <p className={cn("mt-1 text-[11px] font-bold rounded-full px-2 py-0.5", o.status === "completed_independently" ? "bg-mint-100" : o.status.startsWith("completed") ? "bg-sun-100" : "bg-[#F2F0F7]")}>{t(`results.status_${o.status}`)}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card tone="mint" className="space-y-3">
            <SectionTitle icon={<Heart className="h-5 w-5" />}>{t("results.strengths")}</SectionTitle>
            <ul className="space-y-2">{p.strengths.map((s) => <li key={s.code} className="rounded-2xl bg-white/80 p-3 text-sm"><span className="font-semibold">{L(s.text)}</span> {src(s.source)}</li>)}</ul>
          </Card>
          <Card tone="peach" className="space-y-3">
            <SectionTitle icon={<Lightbulb className="h-5 w-5" />}>{t("results.difficulties")}</SectionTitle>
            {p.difficulties.length ? (
              <ul className="space-y-2">{p.difficulties.map((s) => <li key={s.code} className="rounded-2xl bg-white/80 p-3 text-sm"><span className="font-semibold">{L(s.text)}</span> {src(s.source)}</li>)}</ul>
            ) : <p className="text-sm text-ink-soft">{t("results.noDifficulty")}</p>}
          </Card>
        </div>

        {/* ---------------- performance by domain (counts, not scores) */}
        <Card className="space-y-4">
          <SectionTitle icon={<Target className="h-5 w-5" />}>{t("results.byDomain")}</SectionTitle>
          <p className="text-xs text-ink-soft">{t("results.countsNote")}</p>
          <ul className="space-y-3">
            {p.coverage.map((c) => {
              const u = unsucc(c.world);
              const segs: [number, string, string][] = [[c.independent_successes, "bg-mint-300", "results.leg_independent"], [Math.max(0, c.valid - c.independent_successes - u), "bg-sun-300", "results.leg_assisted"], [u, "bg-candy-200", "results.leg_different"], [c.skipped + c.not_assessed, "bg-line-strong", "results.leg_skipped"]];
              return (
                <li key={c.world} className="grid sm:grid-cols-[220px_1fr_auto] items-center gap-3">
                  <div className="flex items-center gap-2"><WorldEmblem world={c.world} size={44} /><div><p className="font-bold text-sm leading-tight">{L(c.label)}</p><p className="text-xs text-ink-soft">{L(c.world_title)}</p></div></div>
                  <div className="flex h-7 rounded-full bg-[#F4F2FA] overflow-hidden" role="img" aria-label={segs.map(([n, , k]) => `${t(k)} ${n}`).join(", ")}>
                    {segs.map(([n, cls, k]) => n > 0 && (
                      <span key={k} className={cn(cls, "h-full grid place-items-center text-xs font-extrabold border-e border-white")} style={{ width: `${(n / maxAct) * 100}%` }}>{n}</span>
                    ))}
                  </div>
                  <Badge tone={c.explored === "fully" ? "sage" : c.explored === "partially" ? "warm" : "neutral"}>{t(`results.explored_${c.explored}`)}</Badge>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-3 text-xs">
            {[["bg-mint-300", "results.leg_independent"], ["bg-sun-300", "results.leg_assisted"], ["bg-candy-200", "results.leg_different"], ["bg-line-strong", "results.leg_skipped"]].map(([c, k]) => (
              <span key={k} className="inline-flex items-center gap-1.5"><i className={cn("inline-block w-3 h-3 rounded", c)} />{t(k)}</span>
            ))}
          </div>
        </Card>

        {/* ---------------- representation comparison */}
        <section className="space-y-3">
          <SectionTitle icon={<BookOpen className="h-5 w-5" />}>{t("results.formats")}</SectionTitle>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {cur.format_observations.filter((f) => f.source === "initial_assessment").map((f) => (
              <Card key={f.format} tone={f.independent_successes ? "mint" : "white"} className="space-y-1 p-4">
                <p className="font-extrabold">{t(`results.fmt_${f.format}`)}</p>
                <p className="text-sm">{t("results.fmtLine", { n: f.comparable_activities, i: f.independent_successes, a: f.assisted_attempts })}</p>
                <p className="text-xs text-ink-soft">{L(f.limitation)}</p>
              </Card>
            ))}
          </div>
          <InfoNote tone="sun">{cur.adaptation_hints.suggested_representation ? t("results.hintFound", { rep: t(`results.rep_${cur.adaptation_hints.suggested_representation}`) }) : t("results.hintNone")}</InfoNote>
        </section>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card tone="yellow" className="space-y-3">
            <SectionTitle icon={<Sparkles className="h-5 w-5" />}>{t("results.helpful")}</SectionTitle>
            <ul className="space-y-2">{p.helpful_accommodations.map((h) => (
              <li key={h.code} className="rounded-2xl bg-white/85 p-3 text-sm"><p className="font-bold">{L(h.text)} {src(h.source)}</p>{h.evidence_text && <p className="text-xs text-ink-soft">{L(h.evidence_text)}</p>}</li>
            ))}</ul>
          </Card>
          <Card tone="sky" className="space-y-3">
            <SectionTitle icon={<Eye className="h-5 w-5" />}>{t("results.preferences")}</SectionTitle>
            {p.preferences.length ? <ul className="space-y-2">{p.preferences.map((s) => <li key={s.code} className="rounded-2xl bg-white/85 p-3 text-sm">{L(s.text)} {src("declared")}</li>)}</ul> : <p className="text-sm text-ink-soft">—</p>}
            <p className="text-xs text-ink-soft">{t("results.prefNote")}</p>
            <SectionTitle icon={<NotebookPen className="h-5 w-5" />}>{t("results.assistance")}</SectionTitle>
            <ul className="text-sm space-y-1">{Object.entries(sc).map(([k, v]) => <li key={k} className="flex justify-between gap-2"><span>{t(`results.status_${k}`)}</span><strong>{v}</strong></li>)}</ul>
          </Card>
        </div>

        {/* ---------------- recommendations (reviewable) */}
        <section className="space-y-3">
          <SectionTitle icon={<Lightbulb className="h-5 w-5" />}>{t("results.recommendations")}</SectionTitle>
          <div className="grid lg:grid-cols-2 gap-6">
            {(["home", "school"] as const).map((aud) => (
              <div key={aud} className="space-y-3">
                <h3 className="flex items-center gap-2 font-extrabold">{aud === "home" ? <Home className="h-5 w-5" aria-hidden="true" /> : <School className="h-5 w-5" aria-hidden="true" />} {t(`results.${aud}`)}</h3>
                {cur.recommendations[aud].map((r) => (
                  <Card key={r.code} className="space-y-2 p-4">
                    {editing?.code === r.code && editing.aud === aud ? (
                      <div className="space-y-2">
                        <Textarea value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} maxLength={400} rows={3} label={t("results.editLabel")} />
                        <div className="flex gap-2"><Button size="sm" onClick={() => review(aud, r.code, "edited", editing.text)}>{t("results.save")}</Button><Button size="sm" variant="ghost" onClick={() => setEditing(null)}>{t("results.cancel")}</Button></div>
                      </div>
                    ) : (
                      <p className="font-bold">{L(r.text)} {r.edited_by && <Badge tone="peach">{t("results.edited")}</Badge>}</p>
                    )}
                    <p className="text-xs"><strong>{t("results.evidence")}</strong> {L(r.evidence_text)} {src(r.source)}</p>
                    <p className="text-xs text-ink-soft">{L(r.limitation)}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setEditing({ aud, code: r.code, text: L(r.text) })}><NotebookPen className="h-3.5 w-3.5" aria-hidden="true" /> {t("results.edit")}</Button>
                      <Button size="sm" variant="ghost" onClick={() => review(aud, r.code, "dismissed")}><X className="h-3.5 w-3.5" aria-hidden="true" /> {t("results.dismiss")}</Button>
                    </div>
                  </Card>
                ))}
              </div>
            ))}
          </div>
        </section>

        {/* ---------------- objectives */}
        <section className="space-y-3">
          <SectionTitle icon={<Target className="h-5 w-5" />}>{t("results.objectives")}</SectionTitle>
          <div className="grid md:grid-cols-2 gap-4">
            {cur.objectives.map((o, i) => (
              <Card key={o.code} tone="lavender" className="space-y-2">
                <p className="font-extrabold flex gap-2"><span className="grid place-items-center w-7 h-7 rounded-full bg-sun-300 shrink-0">{i + 1}</span>{L(o.text)}</p>
                <dl className="text-sm grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                  {(["activity", "accommodation", "follow_up", "parent_role", "teacher_role"] as const).map((k) => (
                    <React.Fragment key={k}><dt className="font-semibold text-ink-soft">{t(`results.obj_${k}`)}</dt><dd>{L(o[k])}</dd></React.Fragment>
                  ))}
                </dl>
                <p className="text-xs text-ink-soft">{L(o.evidence_text)} · {t("results.provisional")}</p>
              </Card>
            ))}
          </div>
        </section>

        {p.ai_summary?.[locale] && (
          <Card tone="lavender" className="space-y-2">
            <SectionTitle icon={<Sparkles className="h-5 w-5" />}>{t("results.aiSummary")}</SectionTitle>
            <p className="text-sm">{p.ai_summary[locale]}</p>
            <p className="text-xs text-ink-soft">{t("results.aiNote")}</p>
          </Card>
        )}

        <Card tone="white" className="space-y-2">
          <SectionTitle>{t("results.notAssessed")}</SectionTitle>
          <ul className="list-disc ps-5 text-sm space-y-1">{[...p.not_assessed, ...p.limitations].map((s) => <li key={s.code}>{L(s.text)}</li>)}</ul>
        </Card>

        {/* ---------------- teacher sharing & next steps */}
        <div className="grid lg:grid-cols-2 gap-6">
          <Card tone="mint" className="space-y-3">
            <SectionTitle icon={<Share2 className="h-5 w-5" />}>{t("results.teacherSharing")}</SectionTitle>
            <label className="flex items-center gap-3 font-semibold">
              <input type="checkbox" className="w-5 h-5 accent-brand-600" checked={lp?.sharing.share_teacher_summary || false} onChange={(e) => share({ share_teacher_summary: e.target.checked })} />
              {t("results.shareToggle")}
            </label>
            <fieldset className="grid sm:grid-cols-2 gap-1.5 text-sm" disabled={!lp?.sharing.share_teacher_summary}>
              <legend className="text-xs text-ink-soft mb-1">{t("results.sectionsLegend")}</legend>
              {SECTIONS.map((s) => (
                <label key={s} className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={(lp?.sharing.sections || []).includes(s)}
                  onChange={() => { const cur = lp?.sharing.sections || []; share({ sections: cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s] }); }} />{t(`results.section_${s}`)}</label>
              ))}
            </fieldset>
            <p className="text-xs text-ink-soft">{t("results.neverMedical")}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => download("teacher_summary", locale)} loading={busy === `teacher_summary-${locale}`}><FileText className="h-4 w-4" aria-hidden="true" /> {t("results.downloadSchool")}</Button>
              <Button variant="ghost" size="sm" onClick={() => openPreview("teacher_summary", locale)}><Eye className="h-4 w-4" aria-hidden="true" /> {t("results.previewSchool")}</Button>
              <Button variant="secondary" size="sm" onClick={makeInvite}><KeyRound className="h-4 w-4" aria-hidden="true" /> {t("results.invite")}</Button>
            </div>
            {invite && <p className="rounded-2xl bg-white p-3 font-mono text-xl font-extrabold tracking-widest text-center" dir="ltr">{invite}</p>}
          </Card>
          <Card tone="peach" className="space-y-3">
            <SectionTitle icon={<Sparkles className="h-5 w-5" />}>{t("results.nextSteps")}</SectionTitle>
            <ul className="list-disc ps-5 text-sm space-y-1">
              <li>{t("results.next1")}</li><li>{t("results.next2")}</li><li>{t("results.next3")}</li>
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setObsOpen(true)}><NotebookPen className="h-4 w-4" aria-hidden="true" /> {t("results.addObservation")}</Button>
              <Link href={`/child/assessment/${childId}`}><Button variant="sun" size="sm"><Sparkles className="h-4 w-4" aria-hidden="true" /> {t("results.moreActivities")}</Button></Link>
            </div>
            {lp?.reports.length ? (
              <div className="pt-2 border-t border-white/60">
                <p className="text-xs font-bold mb-1">{t("results.previousReports")}</p>
                <ul className="text-xs space-y-1">{lp.reports.slice(0, 6).map((r) => <li key={r.id} dir="ltr" className="font-mono">{r.version_label}</li>)}</ul>
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      <Modal open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)} title={t("results.preview")} size="xl"
        footer={<Button variant="outline" onClick={() => frame.current?.contentWindow?.print()}><Printer className="h-4 w-4" aria-hidden="true" /> {t("results.print")}</Button>}>
        {preview && <iframe ref={frame} title={t("results.preview")} srcDoc={preview} className="w-full h-[70vh] rounded-xl border border-line bg-white" sandbox="allow-same-origin allow-modals" />}
      </Modal>
      <Modal open={obsOpen} onOpenChange={setObsOpen} title={t("results.addObservation")}>
        <Textarea value={obsText} onChange={(e) => setObsText(e.target.value)} rows={4} maxLength={2000} label={t("results.obsLabel")} />
        <div className="mt-3 text-end"><Button onClick={addObservation} disabled={obsText.trim().length < 2}>{t("results.save")}</Button></div>
      </Modal>
    </WorkspaceShell>
  );
}
