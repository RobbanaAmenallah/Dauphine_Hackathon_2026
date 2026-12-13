"use client";

import React, { useCallback, useEffect, useState } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Button, Card, EmptyState, ErrorState, InfoNote, PageHeader, PageSkeleton, SectionTitle } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

interface Child { id: string; pseudonym: string }
interface Learner { learner_id: string; child_id: string | null; mastery: Record<string, number> }
interface Pro { id: string; display_name: string; specialty?: string }
interface Access { id: string; professional_name?: string; scopes: string[]; status: string }
interface Note { id: string; text: string; professional_name?: string; kind: string }

const SCOPES = ["progress", "profile", "control"] as const;
const SKILLS = ["counting", "addition_basic"];

function ChildBlock({ child, learner, pros, onChange }: { child: Child; learner?: Learner; pros: Pro[]; onChange: () => void }) {
  const { t } = useI18n();
  const [access, setAccess] = useState<Access[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [pro, setPro] = useState("");
  const [scopes, setScopes] = useState<string[]>(["progress"]);
  const load = useCallback(async () => {
    setAccess((await apiFetch<{ access: Access[] }>(`/api/children/${child.id}/professional-access`)).access);
    setNotes((await apiFetch<{ notes: Note[] }>(`/api/children/${child.id}/professional-notes`)).notes);
  }, [child.id]);
  useEffect(() => { void load(); }, [load]);
  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between"><h2 className="text-lg font-extrabold">{child.pseudonym}</h2>
        {learner ? <Badge tone="success">{t("adaptive.enabled")}</Badge> : (
          <Button onClick={async () => { await apiFetch(`/api/adaptive/children/${child.id}/enable`, { method: "POST" }); onChange(); }}>{t("adaptive.enable")}</Button>)}</div>
      {learner && (
        <>
          <SectionTitle>{t("adaptive.progress")}</SectionTitle>
          <table className="w-full text-sm"><thead><tr><th scope="col" className="text-start">{t("adaptive.skill")}</th><th scope="col" className="text-start">{t("adaptive.estimate")}</th></tr></thead>
            <tbody>{SKILLS.map((s) => <tr key={s}><td>{s}</td><td>{learner.mastery[s] !== undefined ? <><progress max={1} value={learner.mastery[s]} aria-label={s} /> {learner.mastery[s].toFixed(2)}</> : t("adaptive.notObserved")}</td></tr>)}</tbody></table>
          <p className="text-sm"><strong>{t("adaptive.nextSteps")}</strong> — {t("adaptive.nextStepsText")}</p>
        </>
      )}
      <SectionTitle>{t("adaptive.consentTitle")}</SectionTitle>
      <ul className="space-y-1 text-sm">{access.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-2">
          <strong>{a.professional_name}</strong> <Badge tone={a.status === "active" ? "success" : "neutral"}>{t(a.status === "active" ? "adaptive.active" : "adaptive.revoked")}</Badge>
          <span>{a.scopes.map((s) => t(`adaptive.scope_${s}`)).join(", ")}</span>
          {a.status === "active" && <Button size="sm" variant="ghost" onClick={async () => { await apiFetch(`/api/children/${child.id}/professional-access/${a.id}`, { method: "DELETE" }); void load(); }}>{t("adaptive.revoke")}</Button>}
        </li>))}</ul>
      <form className="grid gap-2 md:grid-cols-[1fr_auto]" onSubmit={async (e) => { e.preventDefault(); if (!pro) return; await apiFetch(`/api/children/${child.id}/professional-access`, { method: "POST", json: { professional_id: pro, scopes } }); void load(); }}>
        <label><span className="text-sm font-semibold">{t("adaptive.choose")}</span>
          <select className="mt-1 w-full rounded-xl border border-line p-2" value={pro} onChange={(e) => setPro(e.target.value)}>
            <option value="" />{pros.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label>
        <fieldset className="flex flex-wrap items-end gap-3"><legend className="text-sm font-semibold">{t("adaptive.share")}</legend>
          {SCOPES.map((s) => <label key={s} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={scopes.includes(s)} onChange={(e) => setScopes(e.target.checked ? [...scopes, s] : scopes.filter((x) => x !== s))} />{t(`adaptive.scope_${s}`)}</label>)}
          <Button type="submit" disabled={!pro}>{t("adaptive.grant")}</Button></fieldset>
      </form>
      <SectionTitle>{t("adaptive.notesTitle")}</SectionTitle>
      <ul className="space-y-1 text-sm">{notes.length === 0 && <li>{t("adaptive.noNotes")}</li>}{notes.map((n) => <li key={n.id}><strong>{n.professional_name}</strong> : {n.text}</li>)}</ul>
      <InfoNote>{t("adaptive.disclaimer")}</InfoNote>
    </Card>
  );
}

export default function ParentAdaptivePage() {
  const { t } = useI18n();
  const [children, setChildren] = useState<Child[] | null>(null);
  const [learners, setLearners] = useState<Learner[]>([]);
  const [pros, setPros] = useState<Pro[]>([]);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      setChildren(await apiFetch<Child[]>("/api/children"));
      setLearners((await apiFetch<{ learners: Learner[] }>("/api/adaptive/learners")).learners);
      setPros((await apiFetch<{ professionals: Pro[] }>("/api/professionals")).professionals);
      setFailed(false);
    } catch { setFailed(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return (
    <WorkspaceShell role="parent">
      <PageHeader title={t("adaptive.parentTitle")} description={t("adaptive.parentIntro")} />
      {failed ? <ErrorState title={t("adaptive.error")} onRetry={() => void load()} /> : !children ? <PageSkeleton /> : children.length === 0 ? <EmptyState title={t("adaptive.noChildren")} description={t("adaptive.parentIntro")} /> : (
        <div className="space-y-6">{children.map((c) => <ChildBlock key={c.id} child={c} learner={learners.find((l) => l.child_id === c.id)} pros={pros} onChange={() => void load()} />)}</div>
      )}
    </WorkspaceShell>
  );
}
