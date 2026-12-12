"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Compass, HelpCircle, KeyRound, Languages, LogOut, PauseCircle, RotateCcw, SkipForward, SlidersHorizontal, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";
import { A11yPrefs, AccessibilityPanel, Badge, Button, Card, DEFAULT_A11Y, Input, MathText, Textarea, cn } from "@/components/ui";
import { AudioControls, GuideCharacter, MathVisual } from "@/components/math-visuals";
import { Island, Owl, type IslandKind, type OwlMood } from "@/components/illustrations";
import { RecommendationCard, type Recommendation } from "@/components/recommendation-card";

interface AssessItem {
  id: string;
  mission: string;
  representation: string;
  response_type: "choice" | "count_objects" | "tap_region" | "short_answer" | "drag_drop";
  content: {
    instruction_fr: string;
    instruction_ar?: string;
    audio_script_fr?: string;
    audio_script_ar?: string;
    visual?: Record<string, unknown>;
    choices?: { id: string; label: string }[];
    placeholder?: string;
  };
}
interface ChildInfo {
  pseudonym: string;
  avatar?: string;
  preferred_language?: "fr" | "ar";
}
interface Summary {
  adult_summary?: { observed?: { text: string }[]; uncertainties?: { text: string }[] };
  recommendation?: Recommendation | null;
}

type Stage = "handoff" | "map" | "mission" | "feedback" | "paused" | "handback" | "celebration" | "adult_summary";
const ISLANDS: IslandKind[] = ["story", "shapes", "numbers", "sounds", "discovery", "creativity"];
const PREFS = ["images", "objects", "listening", "reading"] as const;
const AVATARS = ["owl", "fox", "turtle"] as const;

function ChildAssessmentInner() {
  const { childId } = useParams<{ childId: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const errorText = useErrorText();

  const [stage, setStage] = useState<Stage>("handoff");
  const [child, setChild] = useState<ChildInfo | null>(null);
  const [avatar, setAvatar] = useState("owl");
  const [contentLang, setContentLang] = useState<"fr" | "ar">(locale);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [items, setItems] = useState<AssessItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState<Record<string, string>>({});
  const [prefs, setPrefs] = useState<A11yPrefs>(DEFAULT_A11Y);
  const [a11yOpen, setA11yOpen] = useState(false);

  const [choice, setChoice] = useState<string | null>(null);
  const [countVal, setCountVal] = useState(0);
  const [shortVal, setShortVal] = useState("");
  const [helpUsed, setHelpUsed] = useState(false);
  const [replays, setReplays] = useState(0);
  const [feedback, setFeedback] = useState<{ code: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const startedAt = useRef<number>(0);

  const [parentObs, setParentObs] = useState("");
  const [statedPref, setStatedPref] = useState<string>("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const prof = await apiFetch<{ child: ChildInfo; accessibility?: Partial<A11yPrefs> }>(`/api/children/${childId}/profile`);
        setChild(prof.child);
        setAvatar(prof.child.avatar || "owl");
        if (prof.child.preferred_language) setContentLang(prof.child.preferred_language);
        if (prof.accessibility) setPrefs({ ...DEFAULT_A11Y, ...prof.accessibility });
      } catch (err) {
        toast.error(errorText(err));
        router.push("/parent");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childId]);

  const persistPrefs = async (next: A11yPrefs) => {
    setPrefs(next);
    try {
      await apiFetch(`/api/children/${childId}/accessibility`, { method: "PUT", json: next });
    } catch {
      /* the local preference still applies */
    }
  };

  const startSession = async () => {
    setBusy(true);
    try {
      const data = await apiFetch<{ session: { id: string; current_index?: number }; items: AssessItem[] }>("/api/assessments/sessions", {
        method: "POST",
        json: { child_id: childId, concept_id: "fraction_meaning", activity_count: 4, avatar },
      });
      setSessionId(data.session.id);
      setItems(data.items);
      setIdx(Math.min(data.session.current_index || 0, Math.max(0, data.items.length - 1)));
      setStage("map");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const currentItem = items[idx];

  const beginMission = () => {
    setChoice(null);
    setCountVal(0);
    setShortVal("");
    setHelpUsed(false);
    setReplays(0);
    startedAt.current = Date.now();
    setStage("mission");
  };

  const submitAnswer = async (override?: "skipped" | "unclear") => {
    if (!sessionId || !currentItem) return;
    setBusy(true);
    try {
      let answer: Record<string, unknown> | null = null;
      if (!override) {
        if (currentItem.response_type === "choice") answer = { choice };
        else if (currentItem.response_type === "short_answer") answer = { text: shortVal };
        else answer = { count: countVal };
      }
      const res = await apiFetch<{ feedback: string; feedback_code?: string }>(`/api/assessments/sessions/${sessionId}/responses`, {
        method: "POST",
        json: {
          item_id: currentItem.id,
          outcome_override: override || null,
          answer,
          attempts: 1,
          help_requested: helpUsed,
          instruction_replays: replays,
          response_ms: Date.now() - startedAt.current,
          idempotency_key: `${sessionId}-${currentItem.id}-${idx}`,
        },
      });
      const code = res.feedback_code || "correct";
      setFeedback({ code, text: res.feedback });
      setDone((d) => ({ ...d, [currentItem.id]: code }));
      setStage("feedback");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const nextAfterFeedback = () => {
    if (idx + 1 < items.length) {
      setIdx(idx + 1);
      setStage("map");
    } else {
      setStage("handback");
    }
  };

  const pauseAdventure = async () => {
    if (sessionId) {
      try {
        await apiFetch(`/api/assessments/sessions/${sessionId}/pause`, { method: "POST" });
      } catch {
        /* pausing locally is enough */
      }
    }
    setStage("paused");
  };

  const finishForAdult = async () => {
    if (!sessionId) return;
    setBusy(true);
    try {
      const res = await apiFetch<Summary>(`/api/assessments/sessions/${sessionId}/complete`, {
        method: "POST",
        json: { stated_preference: statedPref || null, parent_observation: parentObs.trim() || null },
      });
      setSummary(res);
      setStage("adult_summary");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const generateInvite = async () => {
    try {
      const inv = await apiFetch<{ code: string }>("/api/invitations", { method: "POST", json: { child_id: childId } });
      setInviteCode(inv.code);
      toast.success(t("profile.inviteCreated"));
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const instructionText = currentItem && (contentLang === "ar" && currentItem.content.instruction_ar ? currentItem.content.instruction_ar : currentItem.content.instruction_fr);
  const audioText =
    currentItem &&
    (contentLang === "ar" && currentItem.content.audio_script_ar ? currentItem.content.audio_script_ar : currentItem.content.audio_script_fr || currentItem.content.instruction_fr);
  const shownLang: "fr" | "ar" = contentLang === "ar" && currentItem?.content.instruction_ar ? "ar" : "fr";

  const canSubmit =
    currentItem?.response_type === "choice" ? Boolean(choice) : currentItem?.response_type === "short_answer" ? shortVal.trim().length > 0 : countVal > 0;

  const mood: OwlMood =
    stage === "feedback" ? (feedback?.code === "correct" ? "celebrating" : "encouraging") : stage === "paused" ? "resting" : stage === "mission" ? (helpUsed ? "explaining" : "thinking") : stage === "celebration" || stage === "handback" ? "celebrating" : "welcome";

  const childArea = !["handback", "adult_summary"].includes(stage);
  const name = child?.pseudonym || "";

  return (
    <div
      className={cn(
        "min-h-screen flex flex-col",
        childArea ? "bg-[radial-gradient(circle_at_20%_10%,#EAF5FF,transparent_45%),radial-gradient(circle_at_90%_80%,#E5F7EF,transparent_40%)] bg-surface" : "bg-surface",
        prefs.high_contrast && "a11y-high-contrast",
        prefs.comfortable_spacing && "a11y-spacing",
        (prefs.reduced_motion || prefs.quiet_mode) && "a11y-reduced-motion",
      )}
    >
      <header className="bg-white/90 backdrop-blur border-b border-line px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-10">
        <div className="flex items-center gap-3 min-w-0">
          {prefs.show_guide && <GuideCharacter avatar={avatar} size={40} />}
          <div className="min-w-0">
            <p className="font-extrabold truncate">{stage === "adult_summary" ? t("child.adultTitle") : t("child.adventureOf", { name })}</p>
            {items.length > 0 && childArea && stage !== "handoff" && (
              <p className="text-xs text-ink-soft">{t("child.islandOf", { n: Math.min(idx + 1, items.length), total: items.length })}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setA11yOpen(true)} aria-label={t("a11y.open")}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("a11y.short")}</span>
          </Button>
          {["map", "mission", "feedback"].includes(stage) && (
            <Button variant="secondary" size="sm" onClick={pauseAdventure}>
              <PauseCircle className="h-4 w-4" aria-hidden="true" /> {t("child.pause")}
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => router.push(`/parent/children/${childId}`)}>
            <LogOut className="h-4 w-4 rtl-flip" aria-hidden="true" /> <span className="hidden sm:inline">{t("child.adultExit")}</span>
          </Button>
        </div>
      </header>

      <main id="main" className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-3xl">
          {stage === "handoff" && (
            <Card className="p-7 sm:p-10 text-center space-y-7 rounded-[2rem]">
              <Owl size={140} mood="welcome" className="mx-auto motion-safe:animate-float" />
              <div className="space-y-3">
                <Badge tone="sage">{t("child.noTimer")}</Badge>
                <h1 className="text-3xl sm:text-4xl font-extrabold">{t("child.welcome")}</h1>
                <p className="text-lg text-ink-soft max-w-lg mx-auto">{t("child.welcomeBody", { count: 4 })}</p>
              </div>
              <fieldset className="space-y-3">
                <legend className="text-sm font-semibold text-ink-soft mx-auto">{t("child.chooseCompanion")}</legend>
                <div className="flex justify-center gap-3">
                  {AVATARS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAvatar(id)}
                      aria-pressed={avatar === id}
                      className={cn(
                        "p-3 rounded-3xl border-2 flex flex-col items-center gap-1 cursor-pointer min-w-[96px] min-h-[96px] transition-colors",
                        avatar === id ? "border-brand-500 bg-brand-50" : "border-line bg-white hover:border-brand-200",
                      )}
                    >
                      <GuideCharacter avatar={id} size={52} />
                      <span className="text-sm font-semibold">{t(`child.avatar.${id}`)}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
              <Button variant="child" onClick={startSession} loading={busy} className="w-full sm:w-auto">
                <Compass className="h-6 w-6" aria-hidden="true" /> {t("child.start")}
              </Button>
            </Card>
          )}

          {stage === "map" && (
            <section className="space-y-6" aria-labelledby="map-title">
              <div className="text-center space-y-2">
                <h1 id="map-title" className="text-3xl font-extrabold">
                  {idx === 0 ? t("child.mapFirst") : t("child.mapNext")}
                </h1>
                <p className="text-ink-soft text-lg">{t("child.mapHint")}</p>
              </div>
              <ol className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {items.map((it, i) => {
                  const isDone = i < idx;
                  const current = i === idx;
                  const kind = ISLANDS[i % ISLANDS.length];
                  return (
                    <li
                      key={it.id}
                      aria-current={current ? "step" : undefined}
                      className={cn(
                        "rounded-3xl p-4 text-center space-y-1 border-2 bg-white transition-transform",
                        current ? "border-brand-500 shadow-soft motion-safe:scale-105" : isDone ? "border-mint-300" : "border-transparent opacity-80",
                      )}
                    >
                      <Island kind={kind} size={110} done={isDone} locked={!isDone && !current} className="mx-auto" />
                      <p className="font-extrabold">{t(`child.island.${kind}`)}</p>
                      <p className="text-sm text-ink-soft flex items-center justify-center gap-1">
                        {isDone && <Check className="h-4 w-4 text-success" aria-hidden="true" />}
                        {isDone ? t("child.islandDone") : current ? t("child.islandNow") : t("child.islandSoon")}
                      </p>
                    </li>
                  );
                })}
              </ol>
              <div className="flex justify-center items-center gap-4">
                <Owl size={84} mood="explaining" className="decor hidden sm:block" />
                <Button variant="child" onClick={beginMission}>
                  {t("child.openIsland", { name: t(`child.island.${ISLANDS[idx % ISLANDS.length]}`) })}
                </Button>
              </div>
            </section>
          )}

          {stage === "mission" && currentItem && (
            <Card className="p-6 sm:p-9 space-y-6 rounded-[2rem]">
              <div className="flex items-center gap-2" role="progressbar" aria-valuemin={1} aria-valuemax={items.length} aria-valuenow={idx + 1} aria-label={t("child.islandOf", { n: idx + 1, total: items.length })}>
                {items.map((it, i) => (
                  <div key={it.id} className={cn("h-3 flex-1 rounded-full", i < idx ? "bg-mint-500" : i === idx ? "bg-brand-500" : "bg-line")} />
                ))}
              </div>

              <div className="flex items-start gap-4">
                {prefs.show_guide && <Owl size={72} mood={mood} className="decor shrink-0 hidden sm:block" />}
                <div className="flex-1 space-y-3">
                  <div lang={shownLang} dir={shownLang === "ar" ? "rtl" : "ltr"} style={{ fontSize: `${Math.round(24 * prefs.text_scale)}px` }}>
                    <MathText as="p" text={instructionText} className="font-bold leading-relaxed block" />
                  </div>
                  {currentItem.content.instruction_ar && (
                    <button
                      type="button"
                      onClick={() => setContentLang(contentLang === "ar" ? "fr" : "ar")}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline cursor-pointer"
                    >
                      <Languages className="h-4 w-4" aria-hidden="true" />
                      {t("child.readIn", { lang: t(`common.langName.${contentLang === "ar" ? "fr" : "ar"}`) })}
                    </button>
                  )}
                </div>
              </div>

              <AudioControls text={audioText} lang={shownLang} quietMode={prefs.quiet_mode} showTranscript={prefs.show_transcript} onReplay={() => setReplays((r) => r + 1)} large />

              {currentItem.content.visual && (
                <div className="rounded-3xl bg-surface p-4">
                  <MathVisual
                    visual={currentItem.content.visual as never}
                    interactiveMode={["tap_region", "count_objects", "drag_drop"].includes(currentItem.response_type) ? (currentItem.response_type as "tap_region") : null}
                    selectedCount={countVal}
                    onSelectCount={setCountVal}
                  />
                </div>
              )}

              {currentItem.response_type === "choice" && currentItem.content.choices && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label={t("child.answerChoices")}>
                  {currentItem.content.choices.map((c) => {
                    const active = choice === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setChoice(c.id)}
                        className={cn(
                          "min-h-[72px] rounded-3xl border-[3px] px-5 py-4 text-2xl font-extrabold cursor-pointer transition-colors",
                          active ? "border-brand-600 bg-brand-600 text-white" : "border-line-strong bg-white hover:border-brand-400 hover:bg-brand-50",
                        )}
                      >
                        <bdi dir="ltr">{c.label}</bdi>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentItem.response_type === "short_answer" && (
                <Input label={t("child.yourAnswer")} value={shortVal} onChange={(e) => setShortVal(e.target.value)} placeholder={t("child.writeAnswer")} className="text-2xl py-4" dir="auto" />
              )}

              {helpUsed && (
                <div role="status" className="rounded-3xl bg-sun-50 border-2 border-sun-300 p-5 text-lg">
                  <strong>{t("child.hintTitle")}</strong> {t("child.hintBody")}
                </div>
              )}

              <div className="pt-4 space-y-3 border-t border-line">
                <Button variant="child" className="w-full" disabled={!canSubmit} loading={busy} onClick={() => submitAnswer()}>
                  {t("child.check")}
                </Button>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <Button variant="soft" size="lg" onClick={() => setHelpUsed(true)} disabled={helpUsed}>
                    <HelpCircle className="h-5 w-5" aria-hidden="true" /> {t("child.help")}
                  </Button>
                  <Button variant="outline" size="lg" onClick={() => submitAnswer("unclear")} disabled={busy}>
                    {t("child.unclear")}
                  </Button>
                  <Button variant="outline" size="lg" onClick={() => submitAnswer("skipped")} disabled={busy} className="col-span-2 sm:col-span-1">
                    <SkipForward className="h-5 w-5 rtl-flip" aria-hidden="true" /> {t("child.skip")}
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {stage === "feedback" && feedback && (
            <Card className="p-8 sm:p-10 text-center space-y-6 rounded-[2rem]" role="status" aria-live="polite">
              <Owl size={140} mood={mood} className="mx-auto" />
              <h2 className="text-3xl font-extrabold">{t(`child.fb.${feedback.code}`) || feedback.text}</h2>
              <p className="text-lg text-ink-soft">{t(feedback.code === "correct" ? "child.fbSubCorrect" : "child.fbSubOther")}</p>
              <div className="flex flex-wrap justify-center gap-3">
                {feedback.code === "incorrect" && (
                  <Button variant="outline" size="xl" onClick={beginMission}>
                    <RotateCcw className="h-5 w-5" aria-hidden="true" /> {t("child.replay")}
                  </Button>
                )}
                <Button variant="child" onClick={nextAfterFeedback}>
                  {t("common.continue")}
                </Button>
              </div>
            </Card>
          )}

          {stage === "paused" && (
            <Card className="p-8 sm:p-10 text-center space-y-6 rounded-[2rem]">
              <Owl size={130} mood="resting" className="mx-auto" />
              <h2 className="text-3xl font-extrabold">{t("child.pausedTitle")}</h2>
              <p className="text-lg text-ink-soft max-w-md mx-auto">{t("child.pausedBody")}</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button variant="child" onClick={() => setStage("map")}>
                  {t("child.resume")}
                </Button>
                <Button variant="outline" size="xl" onClick={() => router.push(`/parent/children/${childId}`)}>
                  {t("child.resumeLater")}
                </Button>
              </div>
            </Card>
          )}

          {stage === "handback" && (
            <Card className="p-8 sm:p-10 text-center space-y-6 rounded-[2rem]">
              <Owl size={150} mood="celebrating" className="mx-auto" />
              <Badge tone="sage">{t("child.finished")}</Badge>
              <h1 className="text-3xl sm:text-4xl font-extrabold">{t("child.celebrate", { name })}</h1>
              <p className="text-lg text-ink-soft">{t("child.favoriteQ")}</p>
              <div className="flex flex-wrap justify-center gap-3" role="group" aria-label={t("child.favoriteQ")}>
                {PREFS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setStatedPref(p)}
                    aria-pressed={statedPref === p}
                    className={cn(
                      "px-5 py-3 rounded-2xl border-2 text-lg font-semibold cursor-pointer min-h-[56px]",
                      statedPref === p ? "border-brand-500 bg-brand-50" : "border-line bg-white hover:border-brand-200",
                    )}
                  >
                    {t(`child.pref.${p}`)}
                  </button>
                ))}
              </div>
              <div className="rounded-3xl bg-brand-50 border border-brand-200 p-5 space-y-3">
                <p className="text-lg font-bold">{t("child.handback")}</p>
                <Button size="lg" onClick={() => setStage("celebration")}>
                  {t("child.iAmAdult")}
                </Button>
              </div>
            </Card>
          )}

          {stage === "celebration" && (
            <Card className="p-7 sm:p-9 space-y-5 rounded-[2rem]">
              <div className="flex items-center gap-4">
                <Owl size={72} mood="explaining" className="decor" />
                <div>
                  <h1 className="text-2xl font-extrabold">{t("child.adultStepTitle")}</h1>
                  <p className="text-ink-soft">{t("child.adultStepBody")}</p>
                </div>
              </div>
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label={t("child.islandsRecap")}>
                {items.map((it, i) => (
                  <li key={it.id} className="rounded-2xl bg-surface p-3 text-sm text-center">
                    <p className="font-bold">{t(`child.island.${ISLANDS[i % ISLANDS.length]}`)}</p>
                    <p className="text-ink-soft">{t(`child.outcome.${done[it.id] || "none"}`)}</p>
                  </li>
                ))}
              </ul>
              <Textarea label={t("child.parentObs")} value={parentObs} onChange={(e) => setParentObs(e.target.value)} placeholder={t("child.parentObsPlaceholder")} />
              <Button className="w-full" size="lg" loading={busy} onClick={finishForAdult}>
                {t("child.seeSummary")}
              </Button>
            </Card>
          )}

          {stage === "adult_summary" && summary && (
            <Card className="p-7 sm:p-9 space-y-6 rounded-[2rem]">
              <div className="space-y-2">
                <Badge tone="warm">{t("child.provisional")}</Badge>
                <h1 className="text-2xl font-extrabold">{t("child.summaryTitle", { name })}</h1>
                <p className="text-ink-soft">{t("child.summaryNote")}</p>
              </div>
              <section className="space-y-2">
                <h2 className="font-bold">{t("child.observedToday")}</h2>
                <ul className="space-y-2">
                  {(summary.adult_summary?.observed || []).map((o, i) => (
                    <li key={i} className="p-3 rounded-2xl bg-surface">
                      {o.text}
                    </li>
                  ))}
                </ul>
              </section>
              {!!summary.adult_summary?.uncertainties?.length && (
                <section className="space-y-2">
                  <h2 className="font-bold">{t("child.uncertain")}</h2>
                  <ul className="space-y-2 text-ink-soft">
                    {summary.adult_summary.uncertainties.map((u, i) => (
                      <li key={i} className="p-3 rounded-2xl bg-sun-50 border border-sun-200">
                        {u.text}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {summary.recommendation && <RecommendationCard rec={summary.recommendation} />}
              <section className="rounded-3xl bg-mint-50 border border-mint-200 p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <p className="font-bold text-mint-800">{t("profile.inviteTitle")}</p>
                    <p className="text-sm text-ink-soft">{t("profile.inviteBody")}</p>
                  </div>
                  {!inviteCode && (
                    <Button variant="secondary" onClick={generateInvite}>
                      <KeyRound className="h-4 w-4" aria-hidden="true" /> {t("profile.inviteCreate")}
                    </Button>
                  )}
                </div>
                {inviteCode && (
                  <p className="bg-white rounded-2xl p-4 border border-mint-300 text-center">
                    <span className="block text-sm text-ink-soft">{t("profile.inviteShare")}</span>
                    <bdi dir="ltr" className="text-2xl font-extrabold tracking-widest font-mono">
                      {inviteCode}
                    </bdi>
                  </p>
                )}
              </section>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => router.push(`/parent/children/${childId}`)}>
                  <Sparkles className="h-4 w-4" aria-hidden="true" /> {t("parent.fullProfile")}
                </Button>
                <Button variant="outline" onClick={() => router.push("/parent")}>
                  {t("child.backToDashboard")}
                </Button>
              </div>
            </Card>
          )}
        </div>
      </main>

      <AccessibilityPanel prefs={prefs} onChange={persistPrefs} open={a11yOpen} onClose={() => setA11yOpen(false)} />
    </div>
  );
}

export default function ChildAssessmentPage() {
  return (
    <Suspense fallback={<div className="min-h-screen grid place-items-center bg-surface"><Owl size={96} mood="thinking" /></div>}>
      <ChildAssessmentInner />
    </Suspense>
  );
}
