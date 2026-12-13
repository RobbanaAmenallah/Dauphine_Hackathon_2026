"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Copy, Eye, KeyRound, Lock, NotebookPen, ShieldOff, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import {
  AccommodationChips,
  Badge,
  Button,
  Card,
  ErrorState,
  ForeignText,
  PageSkeleton,
  ProvenanceBadge,
  SectionTitle,
  StatusBadge,
  Textarea,
  useLabels,
} from "@/components/ui";
import { GuideCharacter } from "@/components/math-visuals";
import { RecommendationCard, type Recommendation } from "@/components/recommendation-card";
import { ChildAccountCard } from "@/components/child-account-card";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

interface ProfileResponse {
  child: {
    id: string;
    pseudonym: string;
    grade?: string;
    avatar?: string;
    preferred_language: "fr" | "ar";
    strengths?: string[];
    interests?: string[];
    known_barriers?: string[];
  };
  accessibility?: { required_accommodations?: string[] };
  medical_info?: { disclosed_condition?: string } | null;
  indicators?: { kind: string; text: string }[];
  recommendations?: Recommendation[];
  observations?: { id: string; author_role: string; content: string; created_at?: string }[];
  current_concept?: { id: string } | null;
  assessment?: { completed?: boolean; items?: { text: string }[] } | null;
}
interface Invitation {
  id: string;
  code_hint: string;
  status: string;
  expires_at?: string;
}
interface Summary {
  summary: string;
  suggested_action?: string | null;
  provenance?: string;
  language?: "fr" | "ar";
}

export default function ParentChildProfilePage() {
  const { childId } = useParams<{ childId: string }>();
  const { t, has, locale, formatDate } = useI18n();
  const labels = useLabels();
  const errorText = useErrorText();
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [obsText, setObsText] = useState("");
  const [obsError, setObsError] = useState<string>();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, inv] = await Promise.all([
        apiFetch<ProfileResponse>(`/api/children/${childId}/profile`),
        apiFetch<Invitation[]>(`/api/invitations?child_id=${childId}`),
      ]);
      setProfile(p);
      setInvites(inv);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [childId]);

  useEffect(() => {
    load();
  }, [load, locale]);

  /** Tags are stored as stable ids (or legacy free text); translate when known. */
  const tag = (ns: "interest" | "barrier", v: string) => (has(`onboarding.${ns}.${v}`) ? t(`onboarding.${ns}.${v}`) : v);

  const createInvite = async () => {
    try {
      const res = await apiFetch<{ code: string }>("/api/invitations", { method: "POST", json: { child_id: childId } });
      setNewCode(res.code);
      toast.success(t("profile.inviteCreated"));
      load();
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const revokeInvite = async (id: string) => {
    try {
      await apiFetch(`/api/invitations/${id}/revoke`, { method: "POST" });
      toast.success(t("profile.inviteRevoked"));
      load();
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const addObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsText.trim()) {
      setObsError(t("errors.required"));
      return;
    }
    setObsError(undefined);
    setBusy(true);
    try {
      await apiFetch("/api/observations", {
        method: "POST",
        json: { child_id: childId, content: obsText.trim(), context: "home", shared: true },
      });
      setObsText("");
      toast.success(t("profile.observationSaved"));
      load();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const runSummary = async () => {
    try {
      setSummary(await apiFetch<Summary>(`/api/observations/summarize?child_id=${childId}`, { method: "POST" }));
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  if (failed) {
    return (
      <WorkspaceShell role="parent">
        <ErrorState onRetry={load} />
      </WorkspaceShell>
    );
  }
  if (!profile) {
    return (
      <WorkspaceShell role="parent">
        <PageSkeleton />
      </WorkspaceShell>
    );
  }

  const c = profile.child;
  const tags = [...(c.strengths || []), ...(c.interests || []).map((i) => tag("interest", i))];

  return (
    <WorkspaceShell role="parent">
      <div className="space-y-8">
        <Card className="relative overflow-hidden flex flex-wrap items-center gap-6 p-6 sm:p-8">
          <div className="absolute -bottom-20 -end-10 w-72 h-72 rounded-full bg-brand-50 decor" aria-hidden="true" />
          <span className="relative grid place-items-center w-24 h-24 rounded-3xl bg-brand-50">
            <GuideCharacter avatar={c.avatar} size={80} />
          </span>
          <div className="relative flex-1 min-w-[220px] space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-extrabold">{c.pseudonym}</h1>
              <Badge tone="purple">{labels.grade(c.grade)}</Badge>
              <Badge tone="neutral">{t(`common.langName.${c.preferred_language}`)}</Badge>
            </div>
            {profile.current_concept && (
              <p className="text-ink-soft">
                {t("profile.currentGoal")} <strong className="text-ink">{labels.concept(profile.current_concept.id)}</strong>
              </p>
            )}
            <p className="text-sm text-ink-soft">{t("profile.disclaimer")}</p>
          </div>
          <div className="relative flex flex-col gap-2">
            <Link href={`/child/assessment/${c.id}`}>
              <Button variant="sun" size="lg" className="w-full">
                <Sparkles className="h-5 w-5" aria-hidden="true" /> {t("parent.launchAdventure")}
              </Button>
            </Link>
            <Link href={`/parent/assessment/${c.id}/questionnaire`}>
              <Button variant="outline" size="sm" className="w-full">{t("adventure.openQuestionnaire")}</Button>
            </Link>
            <Link href={`/parent/assessment/${c.id}/results`}>
              <Button variant="soft" size="sm" className="w-full">{t("results.eyebrow")}</Button>
            </Link>
          </div>
        </Card>

        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-8">
            <section className="space-y-3">
              <SectionTitle icon={<Eye className="h-5 w-5" />}>{t("profile.observedTitle")}</SectionTitle>
              {profile.indicators?.length ? (
                <ul className="grid sm:grid-cols-2 gap-3">
                  {profile.indicators.map((ind, i) => (
                    <li key={i} className="rounded-2xl bg-white border border-line p-4 text-sm">
                      {ind.text}
                    </li>
                  ))}
                </ul>
              ) : (
                <Card className="text-sm text-ink-soft">{t("profile.observedEmpty")}</Card>
              )}
            </section>

            <section className="space-y-3">
              <SectionTitle icon={<Sparkles className="h-5 w-5" />}>{t("profile.recosTitle")}</SectionTitle>
              {profile.recommendations?.length ? (
                <div className="space-y-3">
                  {profile.recommendations.slice(0, 4).map((r, i) => (
                    <RecommendationCard key={r.id || i} rec={r} compact={i > 0} />
                  ))}
                </div>
              ) : (
                <Card className="text-sm text-ink-soft">{t("profile.recosEmpty")}</Card>
              )}
            </section>

            <section className="space-y-3">
              <SectionTitle
                icon={<NotebookPen className="h-5 w-5" />}
                action={
                  <Button variant="soft" size="sm" onClick={runSummary}>
                    <Sparkles className="h-4 w-4" aria-hidden="true" /> {t("profile.summarize")}
                  </Button>
                }
              >
                {t("profile.observationsTitle")}
              </SectionTitle>
              {summary && (
                <Card className="bg-sun-50 border-sun-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sun-800">{t("profile.summaryTitle")}</span>
                    <ProvenanceBadge provenance={summary.provenance} />
                  </div>
                  <ForeignText text={summary.summary} lang={summary.language} className="block text-sm" />
                  {summary.suggested_action && (
                    <p className="text-sm font-semibold text-mint-800">
                      {t("profile.lead")} <ForeignText text={summary.suggested_action} lang={summary.language} />
                    </p>
                  )}
                </Card>
              )}
              <Card className="space-y-4">
                <form onSubmit={addObservation} className="space-y-3" noValidate>
                  <Textarea
                    label={t("profile.addObservation")}
                    value={obsText}
                    onChange={(e) => setObsText(e.target.value)}
                    placeholder={t("profile.observationPlaceholder")}
                    error={obsError}
                  />
                  <Button type="submit" loading={busy}>
                    {t("profile.shareObservation")}
                  </Button>
                </form>
                {(profile.observations?.length ?? 0) > 0 && (
                  <ul className="space-y-2.5 pt-2 border-t border-line">
                    {profile.observations!.map((o) => (
                      <li key={o.id} className="p-3.5 rounded-xl bg-surface text-sm space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge tone={o.author_role === "teacher" ? "purple" : "sage"}>
                            {t(o.author_role === "teacher" ? "auth.roleTeacher" : "auth.roleParent")}
                          </Badge>
                          {o.created_at && <span className="text-xs text-ink-faint">{formatDate(o.created_at)}</span>}
                        </div>
                        <ForeignText text={o.content} className="block" />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </section>
          </div>

          <aside className="lg:col-span-4 space-y-6">
            <Card className="space-y-4">
              <h2 className="font-extrabold">{t("profile.strengthsTitle")}</h2>
              {tags.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((x) => (
                    <Badge key={x} tone="warm">
                      {x}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-ink-soft">—</p>
              )}
              <h3 className="text-sm font-bold text-ink-soft pt-1">{t("parent.helpfulTitle")}</h3>
              <AccommodationChips items={profile.accessibility?.required_accommodations} empty={t("parent.helpfulEmpty")} />
              {(c.known_barriers?.length ?? 0) > 0 && (
                <>
                  <h3 className="text-sm font-bold text-ink-soft pt-1">{t("onboarding.context.barriers")}</h3>
                  <ul className="text-sm space-y-1">
                    {c.known_barriers!.map((b) => (
                      <li key={b}>• {tag("barrier", b)}</li>
                    ))}
                  </ul>
                </>
              )}
            </Card>

            <Card className="space-y-4 border-mint-300">
              <div className="flex items-center gap-2">
                <span className="grid place-items-center w-9 h-9 rounded-xl bg-mint-100 text-mint-800">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="font-extrabold">{t("profile.inviteTitle")}</h2>
              </div>
              <p className="text-sm text-ink-soft">{t("profile.inviteBody")}</p>
              <Button variant="secondary" className="w-full" onClick={createInvite}>
                {t("profile.inviteCreate")}
              </Button>
              {newCode && (
                <div className="p-4 rounded-2xl bg-mint-50 border border-mint-300 text-center space-y-2" role="status">
                  <p className="text-xs font-semibold text-mint-800">{t("profile.inviteShare")}</p>
                  <bdi dir="ltr" className="block font-mono text-2xl font-extrabold tracking-[0.2em] text-ink">
                    {newCode}
                  </bdi>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigator.clipboard?.writeText(newCode).then(() => toast.success(t("common.copied")))}
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" /> {t("common.copy")}
                  </Button>
                </div>
              )}
              {invites.length > 0 && (
                <ul className="space-y-2 pt-3 border-t border-line">
                  {invites.slice(0, 5).map((inv) => (
                    <li key={inv.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2">
                        <bdi dir="ltr" className="font-mono font-semibold">
                          ••••-{inv.code_hint}
                        </bdi>
                        <StatusBadge status={inv.status} />
                      </span>
                      {inv.status === "active" && (
                        <button
                          type="button"
                          onClick={() => revokeInvite(inv.id)}
                          className="text-danger font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldOff className="h-4 w-4" aria-hidden="true" /> {t("profile.revoke")}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {profile.medical_info?.disclosed_condition && (
              <Card className="bg-surface space-y-1.5">
                <p className="text-sm font-bold flex items-center gap-2">
                  <Lock className="h-4 w-4 text-brand-600" aria-hidden="true" /> {t("profile.medicalNote")}
                </p>
                <ForeignText text={profile.medical_info.disclosed_condition} className="block text-sm text-ink-soft" />
              </Card>
            )}
            <ChildAccountCard childId={childId} />
          </aside>
        </div>
      </div>
    </WorkspaceShell>
  );
}
