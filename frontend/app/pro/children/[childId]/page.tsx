"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Button, Card, ErrorState, InfoNote, PageHeader, PageSkeleton, SectionTitle } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Controls { adaptation_paused: boolean; forced_representation: string | null; max_difficulty: number | null; require_signoff: boolean; note: string | null }
interface Review { verdict: string; note?: string }
interface Decision { id: string; action: string; rule_id: string; reason: string; mastery_before: number; mastery_after: number; representation: string; created_at: string; review: Review | null }
interface Pending { exercise_id: string; question: string; representation: string }
interface Note { id: string; kind: string; text: string; professional_name?: string }
interface Overview {
  child: { pseudonym: string; age?: number; grade?: string };
  scopes: string[];
  profile: { accessibility_requirements: Record<string, boolean>; preferred_representations: string[] } | null;
  mastery: Record<string, number>;
  controls: Controls;
  decisions: Decision[];
  pending_signoff: Pending[];
  notes: Note[];
}

const REPS = ["abstract_text", "visual_objects", "step_sequence", "diagram"] as const;

export default function ProChildPage({ params }: { params: Promise<{ childId: string }> }) {
  const { childId } = use(params);
  const { t } = useI18n();
  const [ov, setOv] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [ctl, setCtl] = useState<Controls | null>(null);
  const [msg, setMsg] = useState("");
  const [noteKind, setNoteKind] = useState("recommendation");
  const [noteText, setNoteText] = useState("");

  const load = useCallback(async () => {
    try {
      const o = await apiFetch<Overview>(`/api/pro/children/${childId}`);
      setOv(o); setCtl(o.controls); setFailed(false);
    } catch { setFailed(true); }
  }, [childId]);
  useEffect(() => { void load(); }, [load]);

  const canControl = ov?.scopes.includes("control");
  const saveControls = async () => {
    if (!ctl) return;
    await apiFetch(`/api/pro/children/${childId}/controls`, { method: "PUT", json: ctl });
    setMsg(t("pro.saved")); await load();
  };
  const review = async (id: string, verdict: string) => { await apiFetch(`/api/pro/children/${childId}/decisions/${id}/review`, { method: "POST", json: { verdict } }); await load(); };
  const signoff = async (id: string, approve: boolean) => { await apiFetch(`/api/pro/children/${childId}/exercises/${id}/approve?approve=${approve}`, { method: "POST" }); await load(); };
  const addNote = async () => { await apiFetch(`/api/pro/children/${childId}/notes`, { method: "POST", json: { kind: noteKind, text: noteText } }); setNoteText(""); await load(); };

  if (failed) return <WorkspaceShell role="professional"><ErrorState title={t("pro.error")} onRetry={() => void load()} /></WorkspaceShell>;
  if (!ov || !ctl) return <WorkspaceShell role="professional"><PageSkeleton /></WorkspaceShell>;

  return (
    <WorkspaceShell role="professional">
      <Link href="/pro" className="text-sm font-semibold text-brand-700 underline">{t("pro.back")}</Link>
      <PageHeader title={ov.child.pseudonym} description={t("pro.subtitle")} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <SectionTitle>{t("pro.profileTitle")}</SectionTitle>
          {ov.profile ? (
            <dl className="space-y-2 text-sm">
              <div><dt className="font-semibold">{t("pro.req")}</dt>
                <dd className="flex flex-wrap gap-2">{Object.entries(ov.profile.accessibility_requirements).filter(([, v]) => v).map(([k]) => <Badge key={k} tone="purple">{k}</Badge>)}
                  {Object.values(ov.profile.accessibility_requirements).every((v) => !v) && t("pro.none")}</dd></div>
              <div><dt className="font-semibold">{t("pro.prefs")}</dt>
                <dd>{ov.profile.preferred_representations.length ? ov.profile.preferred_representations.join(", ") : t("pro.none")}</dd></div>
            </dl>
          ) : <p className="text-sm">{t("pro.profileHidden")}</p>}
        </Card>
        <Card>
          <SectionTitle>{t("pro.masteryTitle")}</SectionTitle>
          <p className="text-xs text-ink-soft">{t("pro.masteryNote")}</p>
          <ul className="mt-2 space-y-2">
            {["counting", "addition_basic", "equal_parts", "fractions_understanding"].map((s) => (
              <li key={s} className="flex items-center gap-3 text-sm">
                <span className="w-44">{s}</span>
                <progress className="grow" max={1} value={ov.mastery[s] ?? 0} aria-label={s} />
                <span className="tabular-nums w-16 text-end">{ov.mastery[s] !== undefined ? ov.mastery[s].toFixed(3) : t("pro.notObserved")}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-6">
        <SectionTitle>{t("pro.controlsTitle")}</SectionTitle>
        <p className="text-sm text-ink-soft">{t("pro.controlsHint")}</p>
        {!canControl ? <InfoNote>{t("pro.noControl")}</InfoNote> : (
          <form className="mt-3 grid gap-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void saveControls(); }}>
            <label className="flex items-center gap-2"><input type="checkbox" checked={ctl.adaptation_paused} onChange={(e) => setCtl({ ...ctl, adaptation_paused: e.target.checked })} />{t("pro.paused")}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={ctl.require_signoff} onChange={(e) => setCtl({ ...ctl, require_signoff: e.target.checked })} />{t("pro.signoff")}</label>
            <label className="block"><span className="text-sm font-semibold">{t("pro.forced")}</span>
              <select className="mt-1 w-full rounded-xl border border-line p-2" value={ctl.forced_representation ?? ""} onChange={(e) => setCtl({ ...ctl, forced_representation: e.target.value || null })}>
                <option value="">{t("pro.forcedAuto")}</option>
                {REPS.map((r) => <option key={r} value={r}>{t(`pro.rep_${r}`)}</option>)}
              </select></label>
            <label className="block"><span className="text-sm font-semibold">{t("pro.maxDiff")}</span>
              <select className="mt-1 w-full rounded-xl border border-line p-2" value={ctl.max_difficulty ?? ""} onChange={(e) => setCtl({ ...ctl, max_difficulty: e.target.value ? Number(e.target.value) : null })}>
                <option value="">{t("pro.maxDiffNone")}</option>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              </select></label>
            <div className="md:col-span-2 flex items-center gap-3"><Button type="submit">{t("pro.save")}</Button>{msg && <span role="status" className="text-sm">{msg}</span>}</div>
          </form>
        )}
      </Card>

      <Card className="mt-6">
        <SectionTitle>{t("pro.pendingTitle")}</SectionTitle>
        {ov.pending_signoff.length === 0 ? <p className="text-sm">{t("pro.noPending")}</p> : (
          <ul className="space-y-2">{ov.pending_signoff.map((p) => (
            <li key={p.exercise_id} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3">
              <span>{p.question} <Badge>{p.representation}</Badge></span>
              <span className="flex gap-2"><Button size="sm" onClick={() => void signoff(p.exercise_id, true)}>{t("pro.approve")}</Button>
                <Button size="sm" variant="ghost" onClick={() => void signoff(p.exercise_id, false)}>{t("pro.reject")}</Button></span>
            </li>))}</ul>
        )}
      </Card>

      <Card className="mt-6">
        <SectionTitle>{t("pro.decisionsTitle")}</SectionTitle>
        <p className="text-sm text-ink-soft">{t("pro.decisionsHint")}</p>
        {ov.decisions.length === 0 ? <p className="text-sm">{t("pro.noDecisions")}</p> : (
          <ul className="mt-2 space-y-3">{ov.decisions.map((d) => (
            <li key={d.id} className="rounded-xl border border-line p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2"><Badge tone="purple">{t(`pro.act_${d.action}`)}</Badge><span>{t("pro.rule")} <code>{d.rule_id}</code></span>
                <span className="tabular-nums">{t("pro.before")} {d.mastery_before.toFixed(3)} → {t("pro.after")} {d.mastery_after.toFixed(3)}</span></div>
              <p className="mt-1">{d.reason}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {d.review && <Badge tone="warm">{t("pro.reviewed")} : {t(`pro.${d.review.verdict}`)}</Badge>}
                {canControl && (["endorse", "flag", "override"] as const).map((v) => <Button key={v} size="sm" variant="ghost" onClick={() => void review(d.id, v)}>{t(`pro.${v}`)}</Button>)}
              </div>
            </li>))}</ul>
        )}
      </Card>

      <Card className="mt-6">
        <SectionTitle>{t("pro.notesTitle")}</SectionTitle>
        <ul className="space-y-2 text-sm">{ov.notes.length === 0 && <li>{t("pro.noNotes")}</li>}
          {ov.notes.map((n) => <li key={n.id}><Badge>{t(`pro.kind_${n.kind}`)}</Badge> {n.text}</li>)}</ul>
        <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); void addNote(); }}>
          <label><span className="text-sm font-semibold">{t("pro.noteKind")}</span>
            <select className="mt-1 w-full rounded-xl border border-line p-2" value={noteKind} onChange={(e) => setNoteKind(e.target.value)}>
              {["recommendation", "observation", "profile_change_request"].map((k) => <option key={k} value={k}>{t(`pro.kind_${k}`)}</option>)}
            </select></label>
          <label><span className="text-sm font-semibold">{t("pro.noteText")}</span>
            <textarea className="mt-1 w-full rounded-xl border border-line p-2" rows={3} maxLength={800} value={noteText} onChange={(e) => setNoteText(e.target.value)} /></label>
          <div><Button type="submit" disabled={noteText.trim().length < 3}>{t("pro.addNote")}</Button></div>
        </form>
      </Card>
    </WorkspaceShell>
  );
}
