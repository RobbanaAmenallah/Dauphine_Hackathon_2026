"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Lock, Save, ShieldCheck, Sparkles } from "lucide-react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { Badge, Button, Card, ChoiceCard, Input, Select, Textarea, cn } from "@/components/ui";
import { GuideCharacter } from "@/components/math-visuals";
import { Owl, type OwlMood } from "@/components/illustrations";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";

/** Stable ids are stored; labels are translated at display time (see onboarding.barrier.* / onboarding.interest.*). */
const BARRIER_IDS = ["long_texts", "multi_step", "abstract_notation", "visual_distractions", "handwriting_fatigue", "audio_needed"] as const;
const ACCOMMODATION_IDS = ["visual_supports", "chunked_instructions", "concrete_objects", "read_aloud", "readable_spacing", "reduced_distractions"] as const;
const INTEREST_IDS = ["drawing", "animals", "cooking", "football", "music", "space", "nature", "building", "stories"] as const;
const GRADES = ["3e année primaire", "4e année primaire", "5e année primaire"];
const CURRICULA = ["tn_national", "other"] as const;

const STEPS = [
  { key: "child", mood: "welcome" },
  { key: "context", mood: "explaining" },
  { key: "strengths", mood: "encouraging" },
  { key: "privacy", mood: "thinking" },
  { key: "adventure", mood: "celebrating" },
] as const satisfies readonly { key: string; mood: OwlMood }[];

export default function ParentOnboardingPage() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const errorText = useErrorText();
  const [step, setStep] = useState(1);
  const [childId, setChildId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();

  const [pseudonym, setPseudonym] = useState("");
  const [age, setAge] = useState("9");
  const [grade, setGrade] = useState("4e année primaire");
  const [preferredLanguage, setPreferredLanguage] = useState<"fr" | "ar">(locale);
  const [curriculum, setCurriculum] = useState<string>("tn_national");
  const [avatar, setAvatar] = useState("owl");

  const [disclosedCondition, setDisclosedCondition] = useState("");
  const [barriers, setBarriers] = useState<string[]>([]);
  const [accommodations, setAccommodations] = useState<string[]>(["visual_supports"]);
  const [specialistRecs, setSpecialistRecs] = useState("");
  const [observedDiff, setObservedDiff] = useState("");

  const [interests, setInterests] = useState<string[]>([]);
  const [strengths, setStrengths] = useState("");
  const [favoriteActivities, setFavoriteActivities] = useState("");

  const [shareEdu, setShareEdu] = useState(true);
  const [shareObs, setShareObs] = useState(true);

  const toggle = (list: string[], setList: (v: string[]) => void, item: string) =>
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const splitList = (s: string) =>
    s
      .split(/[,،]/)
      .map((x) => x.trim())
      .filter(Boolean);

  const persist = async (nextStep: number, exitAfter = false) => {
    if (!pseudonym.trim()) {
      setNameError(t("errors.required"));
      setStep(1);
      return;
    }
    setNameError(undefined);
    setBusy(true);
    try {
      const base = {
        pseudonym: pseudonym.trim(),
        age: parseInt(age, 10) || 9,
        grade,
        preferred_language: preferredLanguage,
        curriculum,
        avatar,
      };
      let cid = childId;
      if (!cid) {
        const created = await apiFetch<{ id: string }>("/api/children", { method: "POST", json: base });
        cid = created.id;
        setChildId(cid);
      }
      await apiFetch(`/api/children/${cid}`, {
        method: "PATCH",
        json: {
          ...base,
          known_barriers: barriers,
          existing_accommodations: accommodations,
          specialist_recommendations: specialistRecs || undefined,
          observed_difficulties: observedDiff || undefined,
          disclosed_condition: disclosedCondition || undefined,
          interests,
          strengths: splitList(strengths),
          favorite_activities: splitList(favoriteActivities),
          share_educational_context: shareEdu,
          share_observations: shareObs,
          onboarding_step: nextStep,
        },
      });
      await apiFetch(`/api/children/${cid}/accessibility`, {
        method: "PUT",
        json: {
          required_accommodations: accommodations,
          comfortable_spacing: accommodations.includes("readable_spacing"),
          quiet_mode: accommodations.includes("reduced_distractions"),
          audio_enabled: true,
        },
      });
      if (exitAfter) {
        toast.success(t("onboarding.savedForLater"));
        router.push("/parent/children");
      } else {
        setStep(nextStep);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const current = STEPS[step - 1];

  return (
    <WorkspaceShell role="parent">
      <div className="max-w-5xl mx-auto grid lg:grid-cols-[260px_1fr] gap-8">
        {/* Step rail */}
        <aside className="space-y-5">
          <div className="flex lg:flex-col items-center lg:items-start gap-4">
            <Owl size={88} mood={current.mood} className="decor shrink-0" />
            <div className="space-y-1">
              <Badge tone="purple">{t("onboarding.stepOf", { step, total: STEPS.length })}</Badge>
              <p className="text-sm text-ink-soft">{t(`onboarding.${current.key}.guide`)}</p>
            </div>
          </div>
          <ol className="hidden lg:block space-y-1" aria-label={t("onboarding.progressAria")}>
            {STEPS.map((s, i) => {
              const n = i + 1;
              const done = n < step;
              const active = n === step;
              return (
                <li
                  key={s.key}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold",
                    active ? "bg-white shadow-soft text-ink" : "text-ink-soft",
                  )}
                >
                  <span
                    className={cn(
                      "grid place-items-center w-7 h-7 rounded-full text-xs font-bold shrink-0",
                      done ? "bg-mint-500 text-white" : active ? "bg-brand-600 text-white" : "bg-line text-ink-soft",
                    )}
                  >
                    {done ? <Check className="h-4 w-4" aria-hidden="true" /> : n}
                  </span>
                  {t(`onboarding.${s.key}.title`)}
                </li>
              );
            })}
          </ol>
          <div className="lg:hidden h-2 rounded-full bg-line overflow-hidden" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step} aria-label={t("onboarding.progressAria")}>
            <div className="h-full bg-brand-600 rounded-full transition-all" style={{ width: `${(step / STEPS.length) * 100}%` }} />
          </div>
        </aside>

        <div className="space-y-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold">{t(`onboarding.${current.key}.title`)}</h1>
            {step < 5 && (
              <Button variant="ghost" size="sm" onClick={() => persist(step, true)} disabled={busy}>
                <Save className="h-4 w-4" aria-hidden="true" /> {t("onboarding.saveLater")}
              </Button>
            )}
          </div>

          <Card className="p-6 sm:p-8 space-y-7">
            {step === 1 && (
              <div className="space-y-6">
                <p className="text-ink-soft">{t("onboarding.child.intro")}</p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Input
                    label={`${t("onboarding.child.name")} *`}
                    value={pseudonym}
                    onChange={(e) => setPseudonym(e.target.value)}
                    error={nameError}
                    hint={t("onboarding.child.nameHint")}
                  />
                  <Input label={t("onboarding.child.age")} type="number" min={4} max={16} value={age} onChange={(e) => setAge(e.target.value)} />
                  <Select label={t("onboarding.child.grade")} value={grade} onChange={(e) => setGrade(e.target.value)}>
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        {t(`common.grade.${g.replace(/\s+/g, "_")}`)}
                      </option>
                    ))}
                  </Select>
                  <Select label={t("onboarding.child.curriculum")} value={curriculum} onChange={(e) => setCurriculum(e.target.value)}>
                    {CURRICULA.map((c) => (
                      <option key={c} value={c}>
                        {t(`onboarding.curriculum.${c}`)}
                      </option>
                    ))}
                  </Select>
                </div>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold mb-2">{t("onboarding.child.language")}</legend>
                  <p className="text-xs text-ink-soft -mt-1 mb-2">{t("onboarding.child.languageHint")}</p>
                  <div className="grid grid-cols-2 gap-3 max-w-sm">
                    {(["fr", "ar"] as const).map((l) => (
                      <ChoiceCard key={l} selected={preferredLanguage === l} onClick={() => setPreferredLanguage(l)}>
                        <span lang={l} className="font-bold">
                          {l === "fr" ? "Français" : "العربية"}
                        </span>
                      </ChoiceCard>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold mb-2">{t("onboarding.child.companion")}</legend>
                  <div className="flex flex-wrap gap-3">
                    {(["owl", "fox", "turtle"] as const).map((id) => (
                      <ChoiceCard key={id} selected={avatar === id} onClick={() => setAvatar(id)} className="w-28 flex flex-col items-center gap-1.5">
                        <GuideCharacter avatar={id} size={60} />
                        <span className="text-sm font-semibold">{t(`onboarding.avatar.${id}`)}</span>
                      </ChoiceCard>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-7">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">{t("onboarding.context.accommodations")}</legend>
                  <p className="text-xs text-ink-soft mb-3">{t("onboarding.context.accommodationsHint")}</p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {ACCOMMODATION_IDS.map((id) => (
                      <ChoiceCard key={id} selected={accommodations.includes(id)} onClick={() => toggle(accommodations, setAccommodations, id)} tone="mint">
                        <span className="font-semibold text-sm">{t(`onboarding.acc.${id}`)}</span>
                      </ChoiceCard>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold mb-2">{t("onboarding.context.barriers")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {BARRIER_IDS.map((id) => {
                      const active = barriers.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggle(barriers, setBarriers, id)}
                          aria-pressed={active}
                          className={cn(
                            "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm border cursor-pointer transition-colors",
                            active ? "bg-mint-100 border-mint-500 text-mint-800 font-bold" : "bg-white border-line-strong text-ink-soft hover:border-mint-300",
                          )}
                        >
                          {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          {t(`onboarding.barrier.${id}`)}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <Textarea
                  label={`${t("onboarding.context.specialist")} (${t("common.optional")})`}
                  value={specialistRecs}
                  onChange={(e) => setSpecialistRecs(e.target.value)}
                  placeholder={t("onboarding.context.specialistPlaceholder")}
                />
                <div className="rounded-2xl bg-surface border border-line p-5 space-y-3">
                  <p className="flex items-center gap-2 text-sm font-bold">
                    <Lock className="h-4 w-4 text-brand-600" aria-hidden="true" /> {t("onboarding.context.medicalTitle")}
                  </p>
                  <Input
                    aria-label={t("onboarding.context.medicalTitle")}
                    value={disclosedCondition}
                    onChange={(e) => setDisclosedCondition(e.target.value)}
                    placeholder={t("onboarding.context.medicalPlaceholder")}
                  />
                  <p className="text-xs text-ink-soft">{t("onboarding.context.medicalNote")}</p>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold mb-2">{t("onboarding.strengths.interests", { name: pseudonym })}</legend>
                  <div className="flex flex-wrap gap-2">
                    {INTEREST_IDS.map((id) => {
                      const active = interests.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => toggle(interests, setInterests, id)}
                          aria-pressed={active}
                          className={cn(
                            "inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-sm border cursor-pointer transition-colors",
                            active ? "bg-brand-50 border-brand-500 text-brand-800 font-bold" : "bg-white border-line-strong hover:border-brand-300",
                          )}
                        >
                          {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          {t(`onboarding.interest.${id}`)}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <Input label={t("onboarding.strengths.qualities")} hint={t("onboarding.strengths.commaHint")} value={strengths} onChange={(e) => setStrengths(e.target.value)} placeholder={t("onboarding.strengths.qualitiesPlaceholder")} />
                <Input label={t("onboarding.strengths.activities")} value={favoriteActivities} onChange={(e) => setFavoriteActivities(e.target.value)} placeholder={t("onboarding.strengths.activitiesPlaceholder")} />
                <Textarea
                  label={`${t("onboarding.strengths.difficulties")} (${t("common.optional")})`}
                  value={observedDiff}
                  onChange={(e) => setObservedDiff(e.target.value)}
                  placeholder={t("onboarding.strengths.difficultiesPlaceholder")}
                />
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <p className="text-ink-soft">{t("onboarding.privacy.intro")}</p>
                {[
                  { checked: shareEdu, set: setShareEdu, k: "shareEdu" },
                  { checked: shareObs, set: setShareObs, k: "shareObs" },
                ].map(({ checked, set, k }) => (
                  <label key={k} className={cn("flex items-start gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-colors", checked ? "border-brand-400 bg-brand-50/60" : "border-line")}>
                    <input type="checkbox" checked={checked} onChange={(e) => set(e.target.checked)} className="h-5 w-5 accent-brand-600 mt-1" />
                    <span>
                      <span className="block font-bold">{t(`onboarding.privacy.${k}`)}</span>
                      <span className="block text-sm text-ink-soft">{t(`onboarding.privacy.${k}Hint`)}</span>
                    </span>
                  </label>
                ))}
                <p className="rounded-2xl bg-mint-50 border border-mint-200 p-4 text-sm text-mint-800 flex gap-3">
                  <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {t("onboarding.privacy.medical")}
                </p>
              </div>
            )}

            {step === 5 && (
              <div className="text-center space-y-6 py-4">
                <div className="flex justify-center">
                  <GuideCharacter avatar={avatar} size={120} mood="celebrating" />
                </div>
                <div className="space-y-2 max-w-lg mx-auto">
                  <h2 className="text-2xl font-extrabold">{t("onboarding.adventure.heading", { name: pseudonym })}</h2>
                  <p className="text-ink-soft">{t("onboarding.adventure.body")}</p>
                </div>
                <ul className="flex flex-wrap justify-center gap-2 text-sm">
                  {(["noTimer", "noScore", "pause"] as const).map((k) => (
                    <li key={k}>
                      <Badge tone="sage">{t(`onboarding.adventure.${k}`)}</Badge>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <Button size="xl" variant="sun" onClick={() => router.push(`/child/assessment/${childId}`)}>
                    <Sparkles className="h-5 w-5" aria-hidden="true" /> {t("onboarding.adventure.start")}
                  </Button>
                  <Button variant="outline" size="xl" onClick={() => router.push(`/parent/children/${childId}`)}>
                    {t("onboarding.adventure.later")}
                  </Button>
                </div>
              </div>
            )}

            {step < 5 && (
              <div className="flex items-center justify-between gap-3 pt-5 border-t border-line">
                <Button variant="outline" disabled={step === 1 || busy} onClick={() => setStep((s) => s - 1)}>
                  <ArrowLeft className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("common.previous")}
                </Button>
                <Button size="lg" onClick={() => persist(step + 1)} loading={busy}>
                  {t("common.continue")} <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>
    </WorkspaceShell>
  );
}
