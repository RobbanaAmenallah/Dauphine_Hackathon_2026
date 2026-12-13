"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Compass, HelpCircle, KeyRound, Languages, Leaf, Lightbulb, LogOut, PauseCircle, RotateCcw, SkipForward, SlidersHorizontal, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";
import { A11yPrefs, AccessibilityPanel, Badge, Button, Card, DEFAULT_A11Y, Input, MathText, Textarea, cn } from "@/components/ui";
import { AudioControls, GuideCharacter, MathVisual } from "@/components/math-visuals";
import { ISLAND_COLORS, Illustration, Island, Owl, type IslandKind, type OwlMood } from "@/components/illustrations";
import { GameEnvironment, SceneBackground } from "@/components/scenery";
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
/** Each mission's world matches its real content: reading, diagrams, objects, listening. */
const REP_THEME: Record<string, IslandKind> = { accessible_text: "story", diagram: "shapes", objects: "numbers", audio: "sounds", step_by_step: "discovery" };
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
    stage === "feedback"
      ? feedback?.code === "correct"
        ? "celebrating"
        : "encouraging"
      : stage === "paused"
        ? "resting"
        : stage === "mission"
          ? helpUsed
            ? "helping"
            : "curious"
          : stage === "handback"
            ? "celebrating"
            : "welcome";

  const childArea = !["celebration", "adult_summary"].includes(stage);
  const name = child?.pseudonym || "";
  const calm = prefs.quiet_mode;
  const themeOf = (i: number): IslandKind => REP_THEME[items[i]?.representation] || ISLANDS[i % ISLANDS.length];
  const theme: IslandKind | "map" = stage === "mission" || stage === "feedback" ? themeOf(idx) : "map";
  const toggleCalm = (next: boolean) => persistPrefs({ ...prefs, quiet_mode: next });

  return (
    <div
      className={cn(
        "relative isolate min-h-screen flex flex-col",
        !childArea && "bg-bg-cream",
        calm && "calm-mode",
        prefs.high_contrast && "a11y-high-contrast",
        prefs.comfortable_spacing && "a11y-spacing",
        (prefs.reduced_motion || prefs.quiet_mode) && "a11y-reduced-motion",
      )}
    >
      {childArea ? <GameEnvironment theme={theme} calm={calm} /> : <SceneBackground variant="parent" fixed hills={false} />}

      <header className="sticky top-0 z-20 px-3 sm:px-5 pt-3">
        <div className="mx-auto max-w-5xl h-16 rounded-3xl bg-white/85 backdrop-blur-md border border-white shadow-soft px-3 sm:px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            {prefs.show_guide && (
              <span className="grid place-items-center w-11 h-11 rounded-2xl bg-bg-lavender shrink-0">
                <GuideCharacter avatar={avatar} size={38} />
              </span>
            )}
            <div className="min-w-0">
              <p className="font-extrabold truncate">{stage === "adult_summary" ? t("child.adultTitle") : t("child.adventureOf", { name })}</p>
              {items.length > 0 && childArea && stage !== "handoff" && (
                <p className="text-xs font-semibold text-ink-soft">{t("child.islandOf", { n: Math.min(idx + 1, items.length), total: items.length })}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {childArea && (
              <div role="radiogroup" aria-label={t("design.modeLabel")} className="hidden sm:flex items-center rounded-2xl bg-bg-lavender p-1">
                {([false, true] as const).map((isCalm) => (
                  <button
                    key={String(isCalm)}
                    type="button"
                    role="radio"
                    aria-checked={calm === isCalm}
                    onClick={() => toggleCalm(isCalm)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold cursor-pointer min-h-[36px] transition-colors",
                      calm === isCalm ? "bg-white text-brand-800 shadow-soft" : "text-ink-soft hover:text-ink",
                    )}
                  >
                    {isCalm ? <Leaf className="h-4 w-4" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                    {t(isCalm ? "design.modeCalm" : "design.modeAdventure")}
                  </button>
                ))}
              </div>
            )}
            <Button variant="outline" size="sm" onClick={() => setA11yOpen(true)} aria-label={t("a11y.open")}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">{t("a11y.short")}</span>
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
        </div>
      </header>

      <main id="main" className="flex-1 flex items-center justify-center p-4 sm:p-8 pb-24 sm:pb-32">
        <div className={cn("w-full", stage === "map" ? "max-w-5xl" : "max-w-3xl")}>
          {/* ------------------------------------------------ Welcome */}
          {stage === "handoff" && (
            <section className="grid md:grid-cols-[auto_1fr] gap-6 md:gap-8 items-center">
              <div className="relative mx-auto">
                <span className="decor absolute inset-x-0 bottom-0 mx-auto w-48 h-12 rounded-[50%] bg-mint-300/70" aria-hidden="true" />
                <Owl size={200} mood="welcome" className="relative motion-safe:animate-float" />
              </div>
              <div className="rounded-[2.25rem] bg-white/95 backdrop-blur border-[3px] border-white shadow-lift p-6 sm:p-9 space-y-6 text-center md:text-start">
                <div className="space-y-3">
                  <p className="inline-flex items-center gap-2 rounded-full bg-sun-300 px-4 py-1.5 text-base font-extrabold text-ink">
                    <Sparkles className="h-5 w-5" aria-hidden="true" /> {t("design.adventureStarts")}
                  </p>
                  <h1 className="text-3xl sm:text-[2.6rem] font-extrabold leading-tight">{t("child.welcome")}</h1>
                  {name && <p className="text-2xl font-extrabold text-brand-700">{t("design.helloName", { name })}</p>}
                  <p className="text-lg text-ink-soft">{t("child.welcomeBody", { count: 4 })}</p>
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                    <Badge tone="sage">{t("child.noTimer")}</Badge>
                  </div>
                </div>
                <AudioControls text={t("child.welcomeBody", { count: 4 })} lang={locale} quietMode={prefs.quiet_mode} showTranscript={false} />
                <fieldset className="space-y-3">
                  <legend className="text-base font-bold text-ink mb-2">{t("child.chooseCompanion")}</legend>
                  <div className="flex justify-center md:justify-start gap-3">
                    {AVATARS.map((id, i) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setAvatar(id)}
                        aria-pressed={avatar === id}
                        className={cn(
                          "p-3 rounded-[1.75rem] border-[3px] flex flex-col items-center gap-1 cursor-pointer min-w-[100px] min-h-[100px] transition-all",
                          avatar === id
                            ? "border-brand-600 bg-bg-lavender shadow-lift motion-safe:-translate-y-1"
                            : cn("border-white", ["bg-bg-peach", "bg-bg-mint", "bg-bg-sky"][i], "hover:border-brand-200"),
                        )}
                      >
                        <GuideCharacter avatar={id} size={56} />
                        <span className="text-sm font-bold">{t(`child.avatar.${id}`)}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
                  <Button variant="child" onClick={startSession} loading={busy} className="w-full sm:w-auto">
                    <Compass className="h-6 w-6" aria-hidden="true" /> {t("child.start")}
                  </Button>
                  <button
                    type="button"
                    onClick={() => toggleCalm(!calm)}
                    aria-pressed={calm}
                    className="inline-flex items-center gap-2 rounded-2xl border-2 border-mint-300 bg-bg-mint px-4 py-3 font-bold text-mint-800 cursor-pointer min-h-[52px]"
                  >
                    <Leaf className="h-5 w-5" aria-hidden="true" /> {t(calm ? "design.calmOn" : "design.calmOff")}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* ------------------------------------------------ Adventure map */}
          {stage === "map" && (
            <section className="space-y-6" aria-labelledby="map-title">
              <div className="text-center space-y-2">
                <h1 id="map-title" className="text-3xl sm:text-4xl font-extrabold">
                  {idx === 0 ? t("child.mapFirst") : t("child.mapNext")}
                </h1>
                <p className="text-ink-soft text-lg font-semibold">{t("child.mapHint")}</p>
              </div>
              <AdventureMap
                items={items.map((it, i) => ({ id: it.id, kind: themeOf(i), state: i < idx ? "done" : i === idx ? "current" : "soon" }))}
                labelFor={(k) => t(`child.island.${k}`)}
                statusFor={(st) => (st === "done" ? t("child.islandDone") : st === "current" ? t("child.islandNow") : t("child.islandSoon"))}
                avatar={avatar}
              />
              <div className="flex justify-center items-center gap-4">
                <Button variant="child" onClick={beginMission}>
                  {t("child.openIsland", { name: t(`child.island.${themeOf(idx)}`) })}
                </Button>
              </div>
            </section>
          )}

          {/* ------------------------------------------------ Mission (calm task card) */}
          {stage === "mission" && currentItem && (
            <div className="rounded-[2.25rem] bg-white border-[3px] border-white shadow-lift p-5 sm:p-9 space-y-6">
              <div className="flex items-center gap-2">
                <div
                  className="flex flex-1 items-center gap-2"
                  role="progressbar"
                  aria-valuemin={1}
                  aria-valuemax={items.length}
                  aria-valuenow={idx + 1}
                  aria-label={t("child.islandOf", { n: idx + 1, total: items.length })}
                >
                  {items.map((it, i) => (
                    <span key={it.id} className={cn("h-3.5 flex-1 rounded-full", i < idx ? "bg-mint-500" : i === idx ? "bg-brand-500" : "bg-line")} />
                  ))}
                </div>
                <span
                  className="ms-1 inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-extrabold"
                  style={{ background: ISLAND_COLORS[themeOf(idx)].soft, color: ISLAND_COLORS[themeOf(idx)].accent }}
                >
                  {t(`child.island.${themeOf(idx)}`)}
                </span>
              </div>

              <div className="flex items-start gap-3 sm:gap-4">
                {prefs.show_guide && <Owl size={84} mood={mood} className="decor shrink-0 hidden sm:block" />}
                <div className="flex-1 space-y-3 rounded-[1.75rem] bg-bg-lavender border-2 border-brand-200 p-4 sm:p-5">
                  <div lang={shownLang} dir={shownLang === "ar" ? "rtl" : "ltr"} style={{ fontSize: `${Math.round(24 * prefs.text_scale)}px` }}>
                    <MathText as="p" text={instructionText} className="font-bold leading-relaxed block text-ink" />
                  </div>
                  {currentItem.content.instruction_ar && (
                    <button
                      type="button"
                      onClick={() => setContentLang(contentLang === "ar" ? "fr" : "ar")}
                      className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:underline cursor-pointer"
                    >
                      <Languages className="h-4 w-4" aria-hidden="true" />
                      {t("child.readIn", { lang: t(`common.langName.${contentLang === "ar" ? "fr" : "ar"}`) })}
                    </button>
                  )}
                </div>
              </div>

              <AudioControls
                text={audioText}
                lang={shownLang}
                quietMode={prefs.quiet_mode}
                showTranscript={prefs.show_transcript}
                onReplay={() => setReplays((r) => r + 1)}
                large
              />

              {currentItem.content.visual && (
                <div className="rounded-[1.75rem] bg-bg-cream border-2 border-line p-4">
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
                  {currentItem.content.choices.map((c, i) => {
                    const active = choice === c.id;
                    const deco = CHOICE_DECOR[i % CHOICE_DECOR.length];
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setChoice(c.id)}
                        className={cn(
                          "relative min-h-[96px] rounded-[1.75rem] border-[3px] px-5 py-4 text-3xl font-extrabold cursor-pointer transition-all flex items-center justify-center gap-3",
                          active ? "border-brand-600 bg-brand-600 text-white shadow-lift motion-safe:-translate-y-1" : cn("border-transparent text-ink hover:border-brand-400", deco.bg),
                        )}
                      >
                        <span className="absolute top-2.5 start-2.5 w-6 h-6" aria-hidden="true">
                          {deco.mark(active)}
                        </span>
                        <bdi dir="ltr">{c.label}</bdi>
                        {active && <Check className="absolute top-2.5 end-2.5 h-6 w-6" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {currentItem.response_type === "short_answer" && (
                <Input label={t("child.yourAnswer")} value={shortVal} onChange={(e) => setShortVal(e.target.value)} placeholder={t("child.writeAnswer")} className="text-2xl py-4" dir="auto" />
              )}

              {helpUsed && (
                <div role="status" className="flex items-start gap-3 rounded-[1.75rem] bg-bg-yellow border-2 border-sun-300 p-5 text-lg">
                  <Lightbulb className="h-7 w-7 text-sun-700 shrink-0" aria-hidden="true" />
                  <p>
                    <strong>{t("child.hintTitle")}</strong> {t("child.hintBody")}
                  </p>
                </div>
              )}

              <div className="pt-4 space-y-3 border-t-2 border-dashed border-line">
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
            </div>
          )}

          {/* ------------------------------------------------ Feedback: celebrate effort, never punish */}
          {stage === "feedback" && feedback && (
            <div
              className={cn(
                "relative overflow-hidden rounded-[2.25rem] border-[3px] shadow-lift p-8 sm:p-10 text-center space-y-5",
                feedback.code === "correct" ? "bg-bg-mint border-mint-300" : "bg-bg-peach border-peach-200",
              )}
              role="status"
              aria-live="polite"
            >
              {feedback.code === "correct" && <TwinkleStars />}
              <Owl size={150} mood={mood} className="relative mx-auto motion-safe:animate-pop" />
              <h2 className="relative text-3xl sm:text-4xl font-extrabold">{t(`child.fb.${feedback.code}`) || feedback.text}</h2>
              <p className="relative text-xl font-bold text-ink">{t(feedback.code === "correct" ? "design.fbCorrect" : "design.fbTryAgain")}</p>
              <p className="relative text-lg text-ink-soft">{t(feedback.code === "correct" ? "child.fbSubCorrect" : "design.fbEveryTry")}</p>
              {feedback.code !== "correct" && (
                <div className="relative mx-auto max-w-lg rounded-3xl bg-white/90 border-2 border-sun-300 p-4 text-start flex gap-3">
                  <Lightbulb className="h-6 w-6 text-sun-700 shrink-0" aria-hidden="true" />
                  <p className="text-base">
                    <strong>{t("design.otherWay")}</strong> {t("child.hintBody")}
                  </p>
                </div>
              )}
              <div className="relative flex flex-wrap justify-center gap-3 pt-1">
                {feedback.code === "incorrect" && (
                  <Button variant="outline" size="xl" onClick={beginMission}>
                    <RotateCcw className="h-5 w-5" aria-hidden="true" /> {t("child.replay")}
                  </Button>
                )}
                <Button variant="child" onClick={nextAfterFeedback}>
                  {t("common.continue")}
                </Button>
              </div>
            </div>
          )}

          {/* ------------------------------------------------ Pause */}
          {stage === "paused" && (
            <div className="rounded-[2.25rem] bg-bg-lavender border-[3px] border-white shadow-lift p-8 sm:p-10 text-center space-y-6">
              <div className="relative mx-auto w-fit">
                <span className="decor absolute inset-x-0 bottom-2 mx-auto w-44 h-14 rounded-full bg-white" aria-hidden="true" />
                <Owl size={150} mood="resting" className="relative" />
              </div>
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
            </div>
          )}

          {/* ------------------------------------------------ Mission complete: certificate */}
          {stage === "handback" && (
            <div className="relative rounded-[2.25rem] bg-white border-[3px] border-sun-300 shadow-lift p-3 sm:p-4">
              <div className="relative overflow-hidden rounded-[1.9rem] border-2 border-dashed border-sun-300 bg-[radial-gradient(circle_at_50%_0%,#FFF5D6,#FFFDF7_60%)] p-6 sm:p-9 text-center space-y-5">
                <TwinkleStars count={4} />
                <p className="relative mx-auto w-fit rounded-full bg-brand-600 px-5 py-1.5 text-sm font-extrabold text-white">{t("design.certificate")}</p>
                <Owl size={150} mood="celebrating" className="relative mx-auto" />
                <Badge tone="sage" className="relative">
                  {t("child.finished")}
                </Badge>
                <h1 className="relative text-3xl sm:text-4xl font-extrabold">{t("child.celebrate", { name })}</h1>
                <ul className="relative flex flex-wrap justify-center gap-3" aria-label={t("child.islandsRecap")}>
                  {items.map((it, i) => (
                    <li key={it.id} className="flex flex-col items-center gap-1">
                      <Island kind={themeOf(i)} size={72} done />
                      <span className="text-xs font-bold text-ink-soft">{t(`child.island.${themeOf(i)}`)}</span>
                    </li>
                  ))}
                </ul>
                <p className="relative text-lg font-bold text-ink">{t("design.effortMessage")}</p>
                <p className="relative text-lg text-ink-soft">{t("child.favoriteQ")}</p>
                <div className="relative flex flex-wrap justify-center gap-3" role="group" aria-label={t("child.favoriteQ")}>
                  {PREFS.map((p, i) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setStatedPref(p)}
                      aria-pressed={statedPref === p}
                      className={cn(
                        "px-5 py-3 rounded-2xl border-[3px] text-lg font-bold cursor-pointer min-h-[56px] transition-all",
                        statedPref === p ? "border-brand-600 bg-brand-600 text-white" : cn("border-white", ["bg-bg-sky", "bg-bg-mint", "bg-bg-peach", "bg-bg-yellow"][i], "hover:border-brand-300"),
                      )}
                    >
                      {t(`child.pref.${p}`)}
                    </button>
                  ))}
                </div>
                <div className="relative rounded-3xl bg-bg-lavender border-2 border-brand-200 p-5 space-y-3">
                  <p className="text-lg font-bold">{t("child.handback")}</p>
                  <Button size="lg" onClick={() => setStage("celebration")}>
                    {t("child.iAmAdult")}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ------------------------------------------------ Adult area */}
          {stage === "celebration" && (
            <Card tone="lavender" className="p-7 sm:p-9 space-y-5 rounded-[2rem]">
              <div className="flex items-center gap-4">
                <Owl size={80} mood="explaining" className="decor shrink-0" />
                <div>
                  <h1 className="text-2xl font-extrabold">{t("child.adultStepTitle")}</h1>
                  <p className="text-ink-soft">{t("child.adultStepBody")}</p>
                </div>
              </div>
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label={t("child.islandsRecap")}>
                {items.map((it, i) => (
                  <li key={it.id} className="rounded-2xl p-3 text-sm text-center border-2 border-white" style={{ background: ISLAND_COLORS[themeOf(i)].soft }}>
                    <p className="font-bold">{t(`child.island.${themeOf(i)}`)}</p>
                    <p className="text-ink-soft">{t(`child.outcome.${done[it.id] || "none"}`)}</p>
                  </li>
                ))}
              </ul>
              <div className="rounded-2xl bg-white p-4">
                <Textarea label={t("child.parentObs")} value={parentObs} onChange={(e) => setParentObs(e.target.value)} placeholder={t("child.parentObsPlaceholder")} />
              </div>
              <Button className="w-full" size="lg" loading={busy} onClick={finishForAdult}>
                {t("child.seeSummary")}
              </Button>
            </Card>
          )}

          {stage === "adult_summary" && summary && (
            <Card className="p-7 sm:p-9 space-y-6 rounded-[2rem]">
              <div className="flex items-start gap-4">
                <Illustration name="progress" className="decor hidden sm:block w-24 h-20 shrink-0" />
                <div className="space-y-2">
                  <Badge tone="warm">{t("child.provisional")}</Badge>
                  <h1 className="text-2xl font-extrabold">{t("child.summaryTitle", { name })}</h1>
                  <p className="text-ink-soft">{t("child.summaryNote")}</p>
                </div>
              </div>
              <section className="space-y-2 rounded-3xl bg-bg-mint border border-mint-200 p-5">
                <h2 className="font-extrabold text-mint-800">{t("child.observedToday")}</h2>
                <ul className="space-y-2">
                  {(summary.adult_summary?.observed || []).map((o, i) => (
                    <li key={i} className="p-3 rounded-2xl bg-white flex gap-2.5">
                      <Leaf className="h-4 w-4 text-mint-700 shrink-0 mt-1" aria-hidden="true" />
                      <span>{o.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
              {!!summary.adult_summary?.uncertainties?.length && (
                <section className="space-y-2 rounded-3xl bg-bg-yellow border border-sun-200 p-5">
                  <h2 className="font-extrabold text-sun-800">{t("child.uncertain")}</h2>
                  <ul className="space-y-2 text-ink-soft">
                    {summary.adult_summary.uncertainties.map((u, i) => (
                      <li key={i} className="p-3 rounded-2xl bg-white">
                        {u.text}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {summary.recommendation && <RecommendationCard rec={summary.recommendation} />}
              <section className="rounded-3xl bg-bg-lavender border border-brand-200 p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <Illustration name="waiting" className="decor hidden sm:block w-20 h-16 shrink-0" />
                    <div>
                      <p className="font-bold text-brand-800">{t("profile.inviteTitle")}</p>
                      <p className="text-sm text-ink-soft">{t("profile.inviteBody")}</p>
                    </div>
                  </div>
                  {!inviteCode && (
                    <Button variant="secondary" onClick={generateInvite}>
                      <KeyRound className="h-4 w-4" aria-hidden="true" /> {t("profile.inviteCreate")}
                    </Button>
                  )}
                </div>
                {inviteCode && (
                  <p className="bg-white rounded-2xl p-4 border border-brand-200 text-center">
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

/* ================================================================== adventure map */

type MapState = "done" | "current" | "soon";

/** Board-game style journey: islands along a curved path, reflecting the real session progress. */
function AdventureMap({
  items,
  labelFor,
  statusFor,
  avatar,
}: {
  items: { id: string; kind: IslandKind; state: MapState }[];
  labelFor: (k: IslandKind) => string;
  statusFor: (s: MapState) => string;
  avatar: string;
}) {
  const n = Math.max(items.length, 1);
  const pts = items.map((_, i) => ({ x: n === 1 ? 50 : 11 + (78 * i) / (n - 1), y: i % 2 === 0 ? 60 : 32 }));
  const d = pts.reduce((acc, p, i) => {
    if (i === 0) return `M${p.x} ${p.y}`;
    const prev = pts[i - 1];
    const mx = (prev.x + p.x) / 2;
    return `${acc} C${mx} ${prev.y} ${mx} ${p.y} ${p.x} ${p.y}`;
  }, "");
  return (
    <div className="relative overflow-hidden rounded-[2.25rem] bg-[linear-gradient(180deg,#EAF5FF_0%,#D4ECFF_100%)] border-[3px] border-white shadow-lift p-4 sm:p-6">
      <div className="decor bg-doodles-light absolute inset-0 opacity-60" aria-hidden="true" />
      {/* Wide screens: curved board */}
      <div className="relative hidden md:block w-full aspect-[16/7]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full rtl:-scale-x-100" aria-hidden="true">
          <path d={d} stroke="#FFFFFF" fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 22 }} />
          <path d={d} stroke="#B9AAED" fill="none" strokeLinecap="round" strokeDasharray="2 14" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 6 }} />
        </svg>
        <ol className="absolute inset-0">
          {items.map((it, i) => (
            <li
              key={it.id}
              aria-current={it.state === "current" ? "step" : undefined}
              className="absolute -translate-x-1/2 -translate-y-1/2 rtl:translate-x-1/2 flex flex-col items-center text-center"
              style={{ insetInlineStart: `${pts[i].x}%`, top: `${pts[i].y}%` }}
            >
              <MapIsland it={it} label={labelFor(it.kind)} status={statusFor(it.state)} avatar={avatar} />
            </li>
          ))}
        </ol>
      </div>
      {/* Small screens: vertical path */}
      <ol className="md:hidden relative space-y-4 before:absolute before:top-6 before:bottom-6 before:start-[54px] before:w-1.5 before:rounded-full before:bg-[repeating-linear-gradient(180deg,#B9AAED_0_10px,transparent_10px_18px)]">
        {items.map((it) => (
          <li key={it.id} aria-current={it.state === "current" ? "step" : undefined} className="relative flex items-center gap-3">
            <Island kind={it.kind} size={108} done={it.state === "done"} locked={it.state === "soon"} className="shrink-0" />
            <div className={cn("rounded-2xl px-4 py-2 border-2", it.state === "current" ? "bg-brand-600 border-brand-600 text-white" : "bg-white border-white")}>
              <p className="font-extrabold">{labelFor(it.kind)}</p>
              <p className={cn("text-sm font-semibold", it.state === "current" ? "text-white/90" : "text-ink-soft")}>{statusFor(it.state)}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function MapIsland({ it, label, status, avatar }: { it: { kind: IslandKind; state: MapState }; label: string; status: string; avatar: string }) {
  const current = it.state === "current";
  return (
    <>
      <div className="relative">
        {current && <span className="decor absolute inset-0 -m-3 rounded-full bg-sun-300/50 motion-safe:animate-pulse" aria-hidden="true" />}
        {current && (
          <span className="absolute -top-12 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 z-10 motion-safe:animate-bob">
            <GuideCharacter avatar={avatar} size={52} />
          </span>
        )}
        <Island kind={it.kind} size={current ? 150 : 124} done={it.state === "done"} locked={it.state === "soon"} className="relative" />
      </div>
      <div
        className={cn(
          "mt-1 rounded-2xl px-3 py-1.5 border-2 shadow-soft whitespace-nowrap",
          current ? "bg-brand-600 border-brand-600 text-white" : it.state === "done" ? "bg-bg-mint border-mint-300" : "bg-white border-white",
        )}
      >
        <p className="font-extrabold text-sm sm:text-base">{label}</p>
        <p className={cn("text-xs font-bold flex items-center justify-center gap-1", current ? "text-white/90" : "text-ink-soft")}>
          {it.state === "done" && <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />}
          {status}
        </p>
      </div>
    </>
  );
}

/* Neutral, non-semantic markers so options are distinguishable without colour and never hint at the answer. */
const CHOICE_DECOR: { bg: string; mark: (active: boolean) => React.ReactNode }[] = [
  {
    bg: "bg-bg-sky",
    mark: (a) => (
      <svg viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" fill={a ? "#FFFFFF" : "#7EC8F5"} stroke="#243047" strokeWidth="2" />
      </svg>
    ),
  },
  {
    bg: "bg-bg-peach",
    mark: (a) => (
      <svg viewBox="0 0 24 24">
        <rect x="4" y="4" width="16" height="16" rx="3" fill={a ? "#FFFFFF" : "#FFB59D"} stroke="#243047" strokeWidth="2" />
      </svg>
    ),
  },
  {
    bg: "bg-bg-mint",
    mark: (a) => (
      <svg viewBox="0 0 24 24">
        <path d="M12 3l9 17H3z" fill={a ? "#FFFFFF" : "#80D4B2"} stroke="#243047" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    bg: "bg-bg-yellow",
    mark: (a) => (
      <svg viewBox="0 0 24 24">
        <path d="M12 2l3 6.5 7 1-5 4.8 1.2 7L12 18l-6.2 3.3 1.2-7-5-4.8 7-1z" fill={a ? "#FFFFFF" : "#FFD66B"} stroke="#243047" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    ),
  },
];

const STAR_SPOTS = ["top-[8%] start-[10%]", "top-[14%] end-[12%]", "top-[46%] start-[5%]", "top-[40%] end-[6%]", "bottom-[12%] start-[22%]", "bottom-[16%] end-[20%]"];

/** A few gentle twinkling stars (decorative; hidden in calm mode, static with reduced motion). */
function TwinkleStars({ count = 6 }: { count?: number }) {
  return (
    <div className="decor pointer-events-none absolute inset-0" aria-hidden="true">
      {STAR_SPOTS.slice(0, count).map((cls, i) => (
        <span key={i} className={cn("absolute w-7 h-7 motion-safe:animate-twinkle", cls)} style={{ animationDelay: `${i * 0.35}s` }}>
          <svg viewBox="0 0 40 40">
            <path d="M20 3l4.5 10 11 1.5-8 7.5 2 11-9.5-5.2-9.5 5.2 2-11-8-7.5 11-1.5z" fill={i % 2 ? "#FFD66B" : "#F5A9D0"} stroke="#243047" strokeWidth="2" />
          </svg>
        </span>
      ))}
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
