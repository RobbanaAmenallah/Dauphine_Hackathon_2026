"use client";

/**
 * « Le monde des découvertes » — supervised initial educational assessment (parent's device).
 *
 * handoff (adult) → welcome → tutorial (unscored calibration) → comfort (Adventure / Calm)
 * → map → mission → feedback → … → done → handback (adult) → results dashboard.
 * The server's deterministic engine chooses every next mission; expected answers never reach
 * this page; pause / skip / break are never failures; progress is saved after each mission.
 */
import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ClipboardList, Coffee, HandHelping, Leaf, LogOut, Map as MapIcon, PauseCircle, Play, SkipForward, SlidersHorizontal, Sparkles, Star, Volume2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";
import { A11yPrefs, AccessibilityPanel, Badge, Button, DEFAULT_A11Y, Modal, Textarea, cn } from "@/components/ui";
import { AudioControls } from "@/components/math-visuals";
import { Owl, type OwlMood } from "@/components/illustrations";
import { Glyph, WORLD_THEME, WorldEmblem, WorldScene, type WorldId } from "@/components/assessment/art";
import { GAME_COMPONENTS, type Answer, type PublicActivity } from "@/components/assessment/games";

type Bi = { fr: string; ar: string };
interface WorldState { id: WorldId; status: "not_started" | "explored" | "not_assessed"; activities: number; core_games: string[]; optional_games: string[] }
interface Decision { action: string; reason_code: string; world?: string; game?: string; params?: Record<string, unknown> }
interface AssessState {
  session: { id: string; status: string; display_mode: "adventure" | "calm"; calibration: Record<string, unknown>; comfort_preferences: Record<string, unknown>; settings: { content_language?: "fr" | "ar" } };
  current_activity: PublicActivity | null;
  worlds: WorldState[];
  world_meta: { id: WorldId; title: Bi; objective: Bi }[];
  stars: number;
  resumed?: boolean;
}
type Stage = "loading" | "handoff" | "welcome" | "tutorial" | "comfort" | "map" | "mission" | "feedback" | "break" | "paused" | "done" | "handback";
const ASSIST = ["none", "clarification", "hint", "substantial", "adult_answer"] as const;
type Assist = (typeof ASSIST)[number];

/** Wall-clock helper kept outside render (used only in event handlers). */
function nowMs() {
  return Date.now();
}

function key() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function AdventureInner() {
  const { childId } = useParams<{ childId: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const errorText = useErrorText();

  const [stage, setStage] = useState<Stage>("loading");
  const [child, setChild] = useState<{ pseudonym: string; preferred_language?: "fr" | "ar" } | null>(null);
  const [questionnaireDone, setQuestionnaireDone] = useState(false);
  const [st, setSt] = useState<AssessState | null>(null);
  const [prefs, setPrefs] = useState<A11yPrefs>(DEFAULT_A11Y);
  const [requiredAcc, setRequiredAcc] = useState<string[]>([]);
  const [a11yOpen, setA11yOpen] = useState(false);
  const [contentLang, setContentLang] = useState<"fr" | "ar">(locale);
  const [activity, setActivity] = useState<PublicActivity | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [assist, setAssist] = useState<Assist>("none");
  const [assistOpen, setAssistOpen] = useState(false);
  const [replays, setReplays] = useState(0);
  const [textRevealed, setTextRevealed] = useState(false);
  const [feedback, setFeedback] = useState<{ code: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [parentObs, setParentObs] = useState("");
  const [tutorialStep, setTutorialStep] = useState(0);
  const [calib, setCalib] = useState<Record<string, boolean>>({});
  const [needsHelp, setNeedsHelp] = useState(false);
  const [comfortChoice, setComfortChoice] = useState<"adventure" | "calm">("adventure");
  const [largerText, setLargerText] = useState(false);
  const [wantsAudio, setWantsAudio] = useState(false);
  const startedAt = useRef(0);
  const submitKey = useRef<string>("");

  const calm = (st?.session.display_mode || comfortChoice) === "calm" || prefs.quiet_mode;

  useEffect(() => {
    (async () => {
      try {
        const [prof, q] = await Promise.all([
          apiFetch<{ child: { pseudonym: string; preferred_language?: "fr" | "ar" }; accessibility?: Partial<A11yPrefs> & { required_accommodations?: string[] } }>(`/api/children/${childId}/profile`),
          apiFetch<{ questionnaire: { completed: boolean } }>(`/api/initial-assessment/children/${childId}/questionnaire`),
        ]);
        setChild(prof.child);
        if (prof.child.preferred_language) setContentLang(prof.child.preferred_language);
        if (prof.accessibility) setPrefs({ ...DEFAULT_A11Y, ...prof.accessibility });
        setRequiredAcc(prof.accessibility?.required_accommodations || []);
        setQuestionnaireDone(Boolean(q.questionnaire?.completed));
        setStage("handoff");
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
      /* local preference still applies */
    }
  };

  const start = async () => {
    setBusy(true);
    try {
      const s = await apiFetch<AssessState>("/api/initial-assessment/sessions", { method: "POST", json: { child_id: childId, content_language: contentLang } });
      setSt(s);
      if (s.session.settings?.content_language) setContentLang(s.session.settings.content_language);
      if (s.session.display_mode) setComfortChoice(s.session.display_mode);
      const calibrated = Object.keys(s.session.calibration || {}).length > 0;
      setStage(calibrated ? "map" : "welcome");
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const saveCalibration = async () => {
    if (!st) return;
    try {
      const s = await apiFetch<AssessState>(`/api/initial-assessment/sessions/${st.session.id}/calibration`, {
        method: "POST", json: { interaction_mode: needsHelp ? "adult_assisted" : "tap", checks: calib, needs_adult_help: needsHelp },
      });
      setSt(s);
      setStage("comfort");
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const saveComfort = async (mode: "adventure" | "calm") => {
    if (!st) return;
    try {
      const s = await apiFetch<AssessState>(`/api/initial-assessment/sessions/${st.session.id}/comfort`, {
        method: "POST", json: { chosen_screen: mode, display_mode: mode, wants_audio: wantsAudio, larger_text: largerText, reduced_motion: mode === "calm" },
      });
      setSt(s);
      if (largerText) setPrefs((p) => ({ ...p, text_scale: Math.max(p.text_scale, 1.25) }));
      if (wantsAudio) setPrefs((p) => ({ ...p, audio_enabled: true }));
      setStage("map");
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const switchMode = async (mode: "adventure" | "calm") => {
    setComfortChoice(mode);
    if (!st) return;
    try {
      const s = await apiFetch<AssessState>(`/api/initial-assessment/sessions/${st.session.id}/comfort`, { method: "POST", json: { display_mode: mode } });
      setSt(s);
    } catch {
      /* keep local mode */
    }
  };

  const refresh = useCallback(async () => {
    if (!st) return;
    const s = await apiFetch<AssessState>(`/api/initial-assessment/sessions/${st.session.id}`);
    setSt(s);
  }, [st]);

  const nextMission = async (opts?: { requested_game?: string; continue_after_break?: boolean }) => {
    if (!st) return;
    setBusy(true);
    try {
      const r = await apiFetch<{ decision: Decision; activity: PublicActivity | null }>(`/api/initial-assessment/sessions/${st.session.id}/next`, { method: "POST", json: opts || {} });
      setDecision(r.decision);
      if (r.activity) {
        setActivity(r.activity);
        setAnswer(null);
        setAssist("none");
        setReplays(0);
        setTextRevealed(false);
        submitKey.current = key();
        startedAt.current = nowMs();
        setStage("mission");
      } else if (r.decision.action === "suggest_break") {
        setStage("break");
      } else {
        setStage("done");
      }
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (outcome: "answered" | "skipped" | "not_completed" = "answered") => {
    if (!st || !activity) return;
    let out = outcome;
    if (outcome === "answered" && activity.game === "memory_pairs" && answer && !answer.completed) out = "not_completed";
    setBusy(true);
    try {
      const r = await apiFetch<{ feedback: { code: string; text: string } | null; duplicate: boolean }>(`/api/initial-assessment/sessions/${st.session.id}/observations`, {
        method: "POST",
        json: {
          activity_id: activity.activity_id, answer: out === "answered" || out === "not_completed" ? answer : null, outcome: out,
          assistance_level: assist, instruction_replays: replays, text_revealed: textRevealed, interaction_method: needsHelp ? "adult_assisted" : "tap",
          response_ms: nowMs() - startedAt.current, idempotency_key: submitKey.current,
        },
      });
      setFeedback(r.feedback || { code: "done", text: t("adventure.saved") });
      setStage("feedback");
      void refresh();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const pause = async () => {
    if (!st) return;
    try {
      await apiFetch(`/api/initial-assessment/sessions/${st.session.id}/pause`, { method: "POST" });
    } catch {
      /* local pause still shown */
    }
    setStage("paused");
  };

  const finish = async () => {
    if (!st) return;
    setBusy(true);
    try {
      await apiFetch(`/api/initial-assessment/sessions/${st.session.id}/complete`, { method: "POST", json: { parent_observation: parentObs || null } });
      router.push(`/parent/assessment/${childId}/results`);
    } catch (err) {
      toast.error(errorText(err));
      setBusy(false);
    }
  };

  const worldOf = (activity?.world || decision?.world || "attention") as WorldId;
  const sceneWorld: WorldId | "map" = ["mission", "feedback"].includes(stage) ? worldOf : "map";
  const worldTitle = (id: string) => st?.world_meta.find((w) => w.id === id)?.title[locale] || "";
  const name = child?.pseudonym || "";
  const mood: OwlMood = stage === "feedback" ? (feedback?.code === "correct" ? "celebrating" : "encouraging") : stage === "paused" || stage === "break" ? "resting" : stage === "mission" ? (assist !== "none" ? "helping" : "curious") : stage === "done" ? "celebrating" : "welcome";
  const Game = activity ? GAME_COMPONENTS[activity.game] : null;
  const instruction = activity?.public.instruction as string | undefined;
  const audioScript = (activity?.public.audio_script as string | undefined) || instruction;
  const hideInstruction = activity?.format === "audio" || activity?.game === "math_task";
  const textScale = prefs.text_scale || 1;

  return (
    <div className={cn("relative isolate min-h-screen flex flex-col", calm && "calm-mode", prefs.high_contrast && "a11y-high-contrast", prefs.comfortable_spacing && "a11y-spacing", (prefs.reduced_motion || calm) && "a11y-reduced-motion")}>
      {["handoff", "handback", "loading"].includes(stage) ? <div className="fixed inset-0 -z-10 bg-bg-cream" aria-hidden="true" /> : <WorldScene world={sceneWorld} calm={calm} />}

      <header className="sticky top-0 z-20 px-3 sm:px-5 pt-3">
        <div className="mx-auto max-w-5xl min-h-16 rounded-3xl bg-white/90 backdrop-blur-md border border-white shadow-soft px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid place-items-center w-11 h-11 rounded-2xl bg-bg-lavender shrink-0"><Owl size={38} mood={mood} /></span>
            <div className="min-w-0">
              <p className="font-extrabold truncate">{["handoff", "handback"].includes(stage) ? t("adventure.adultSpace") : t("adventure.worldOf", { name })}</p>
              {st && !["handoff", "handback"].includes(stage) && (
                <p className="text-xs font-semibold text-ink-soft flex items-center gap-1"><Star className="h-3.5 w-3.5 text-sun-600" aria-hidden="true" /> {t("adventure.stars", { n: st.stars })}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {st && !["handoff", "handback"].includes(stage) && (
              <div role="radiogroup" aria-label={t("adventure.displayMode")} className="hidden sm:flex items-center rounded-2xl bg-bg-lavender p-1">
                {(["adventure", "calm"] as const).map((m) => (
                  <button key={m} type="button" role="radio" aria-checked={(calm ? "calm" : "adventure") === m} onClick={() => switchMode(m)}
                    className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold cursor-pointer min-h-[36px]", (calm ? "calm" : "adventure") === m ? "bg-white text-brand-800 shadow-soft" : "text-ink-soft hover:text-ink")}>
                    {m === "calm" ? <Leaf className="h-4 w-4" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                    {t(m === "calm" ? "adventure.calmMode" : "adventure.adventureMode")}
                  </button>
                ))}
              </div>
            )}
            <Button variant="outline" size="sm" onClick={() => setA11yOpen(true)} aria-label={t("a11y.open")}><SlidersHorizontal className="h-4 w-4" aria-hidden="true" /></Button>
            {["map", "mission", "feedback"].includes(stage) && (
              <Button variant="secondary" size="sm" onClick={pause}><PauseCircle className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">{t("adventure.pause")}</span></Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => router.push(`/parent/children/${childId}`)}><LogOut className="h-4 w-4 rtl-flip" aria-hidden="true" /> <span className="hidden md:inline">{t("adventure.exit")}</span></Button>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1 flex items-start sm:items-center justify-center p-4 sm:p-8 pb-24" style={{ fontSize: `${Math.round(16 * textScale)}px` }}>
        <div className={cn("w-full", stage === "map" ? "max-w-5xl" : "max-w-3xl")}>
          {stage === "loading" && <p className="text-center font-bold text-ink-soft" aria-live="polite">{t("adventure.loading")}</p>}

          {/* ---------------------------------------------- adult handoff */}
          {stage === "handoff" && (
            <section className="rounded-[2rem] bg-white border border-line shadow-lift p-6 sm:p-9 space-y-5">
              <div className="flex items-center gap-4">
                <Owl size={96} mood="welcome" />
                <div>
                  <p className="text-sm font-bold text-brand-700">{t("adventure.adultSpace")}</p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold">{t("adventure.handoffTitle", { name })}</h1>
                </div>
              </div>
              <ul className="grid sm:grid-cols-2 gap-3 text-sm">
                {["handoff1", "handoff2", "handoff3", "handoff4"].map((k) => (
                  <li key={k} className="rounded-2xl bg-bg-lavender p-3 font-semibold">{t(`adventure.${k}`)}</li>
                ))}
              </ul>
              {!questionnaireDone && (
                <div className="rounded-2xl border-2 border-sun-300 bg-bg-yellow p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="font-semibold">{t("adventure.questionnaireFirst")}</p>
                  <Link href={`/parent/assessment/${childId}/questionnaire`}><Button variant="sun"><ClipboardList className="h-4 w-4" aria-hidden="true" /> {t("adventure.openQuestionnaire")}</Button></Link>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-bold">{t("adventure.contentLanguage")}</span>
                {(["fr", "ar"] as const).map((l) => (
                  <button key={l} type="button" aria-pressed={contentLang === l} onClick={() => setContentLang(l)}
                    className={cn("rounded-xl border-2 px-4 py-2 font-bold cursor-pointer", contentLang === l ? "border-brand-600 bg-brand-50" : "border-line")}>{t(`adventure.lang_${l}`)}</button>
                ))}
              </div>
              <p className="text-xs text-ink-soft">{t("adventure.notClinical")}</p>
              <Button size="xl" variant="primary" onClick={start} loading={busy}><Play className="h-5 w-5 rtl-flip" aria-hidden="true" /> {t("adventure.giveDevice")}</Button>
            </section>
          )}

          {/* ---------------------------------------------- welcome */}
          {stage === "welcome" && (
            <section className="grid md:grid-cols-[auto_1fr] gap-6 items-center">
              <Owl size={210} mood="welcome" className="mx-auto motion-safe:animate-float" />
              <div className="rounded-[2.25rem] bg-white/95 border-[3px] border-white shadow-lift p-6 sm:p-9 space-y-5 text-center md:text-start">
                <p className="inline-flex items-center gap-2 rounded-full bg-sun-300 px-4 py-1.5 font-extrabold"><Sparkles className="h-5 w-5" aria-hidden="true" /> {t("adventure.welcomeBadge")}</p>
                <h1 className="text-3xl sm:text-[2.5rem] font-extrabold leading-tight">{t("adventure.welcomeTitle", { name })}</h1>
                <p className="text-lg text-ink-soft">{t("adventure.welcomeBody")}</p>
                <div className="flex flex-wrap gap-2 justify-center md:justify-start"><Badge tone="sage">{t("adventure.noTimer")}</Badge><Badge tone="sky">{t("adventure.breakAnytime")}</Badge></div>
                <Button variant="child" onClick={() => setStage("tutorial")}>{t("adventure.letsGo")}</Button>
              </div>
            </section>
          )}

          {/* ---------------------------------------------- tutorial / calibration (unscored) */}
          {stage === "tutorial" && (
            <section className="rounded-[2.25rem] bg-white/95 border-[3px] border-white shadow-lift p-6 sm:p-9 space-y-6 text-center">
              <p className="text-sm font-bold text-ink-soft">{t("adventure.tutorialStep", { n: tutorialStep + 1, total: 3 })} · {t("adventure.practice")}</p>
              {tutorialStep === 0 && (
                <>
                  <h2 className="text-2xl font-extrabold">{t("adventure.tapBigStar")}</h2>
                  <button type="button" onClick={() => { setCalib({ ...calib, large_button: true, next_screen: true }); setTutorialStep(1); }}
                    className="mx-auto grid place-items-center w-44 h-44 rounded-full bg-sun-300 border-[4px] border-white shadow-lift cursor-pointer focus-visible:ring-4 focus-visible:ring-brand-300" aria-label={t("adventure.bigStar")}>
                    <Glyph kind="star" size={120} />
                  </button>
                </>
              )}
              {tutorialStep === 1 && (
                <>
                  <h2 className="text-2xl font-extrabold">{t("adventure.chooseBall")}</h2>
                  <div className="flex justify-center gap-4">
                    {["apple", "ball", "flower"].map((k) => (
                      <button key={k} type="button" className="grid place-items-center rounded-3xl border-[3px] border-line-strong bg-white p-3 cursor-pointer hover:border-brand-400 focus-visible:ring-4 focus-visible:ring-brand-300"
                        aria-label={t(`adventure.obj_${k}`)} onClick={() => { setCalib({ ...calib, select_object: true, selected_expected: k === "ball" }); setTutorialStep(2); }}>
                        <Glyph kind={k} size={88} />
                      </button>
                    ))}
                  </div>
                  <p className="text-sm text-ink-soft">{t("adventure.anyAnswerOk")}</p>
                </>
              )}
              {tutorialStep === 2 && (
                <>
                  <h2 className="text-2xl font-extrabold">{t("adventure.listenOwl")}</h2>
                  <div className="max-w-md mx-auto"><AudioControls text={t("adventure.owlHello")} lang={locale} quietMode={!prefs.audio_enabled} showTranscript={prefs.show_transcript} large /></div>
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button variant="secondary" size="lg" onClick={() => { setCalib({ ...calib, audio_heard: true, language_ok: true }); setWantsAudio(true); }}><Volume2 className="h-5 w-5" aria-hidden="true" /> {t("adventure.iHear")}</Button>
                    <Button variant="outline" size="lg" onClick={() => setCalib({ ...calib, audio_heard: false })}>{t("adventure.iDontHear")}</Button>
                  </div>
                  <label className="flex items-center justify-center gap-2 text-sm font-semibold">
                    <input type="checkbox" checked={needsHelp} onChange={(e) => setNeedsHelp(e.target.checked)} className="w-5 h-5 accent-brand-600" />
                    {t("adventure.adultHelpsDevice")}
                  </label>
                  <Button variant="child" onClick={saveCalibration} disabled={calib.audio_heard === undefined}>{t("adventure.continue")}</Button>
                </>
              )}
            </section>
          )}

          {/* ---------------------------------------------- comfort */}
          {stage === "comfort" && (
            <section className="rounded-[2.25rem] bg-white/95 border-[3px] border-white shadow-lift p-6 sm:p-9 space-y-6">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-center">{t("adventure.whichScreen")}</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                {(["adventure", "calm"] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={comfortChoice === m} onClick={() => setComfortChoice(m)}
                    className={cn("rounded-[1.75rem] border-[3px] p-3 text-start cursor-pointer focus-visible:ring-4 focus-visible:ring-brand-300", comfortChoice === m ? "border-brand-600 bg-brand-50" : "border-line")}>
                    <div className="h-32 rounded-2xl overflow-hidden relative" style={{ background: m === "calm" ? "#F7F5FC" : WORLD_THEME.attention.sky }}>
                      {m === "adventure" && (<><span className="absolute bottom-0 inset-x-0 h-10" style={{ background: WORLD_THEME.attention.ground }} /><span className="absolute bottom-6 start-4"><Glyph kind="tree" size={56} /></span><span className="absolute top-3 end-6"><Glyph kind="butterfly" color="yellow" size={36} /></span></>)}
                      <span className="absolute inset-x-10 top-10 h-14 rounded-xl bg-white border border-line" />
                    </div>
                    <p className="mt-2 text-lg font-extrabold">{t(m === "calm" ? "adventure.calmMode" : "adventure.adventureMode")}</p>
                    <p className="text-sm text-ink-soft">{t(m === "calm" ? "adventure.calmDesc" : "adventure.adventureDesc")}</p>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap justify-center gap-4 text-base font-semibold">
                <label className="flex items-center gap-2"><input type="checkbox" className="w-5 h-5 accent-brand-600" checked={largerText} onChange={(e) => setLargerText(e.target.checked)} /> {t("adventure.biggerText")}</label>
                <label className="flex items-center gap-2"><input type="checkbox" className="w-5 h-5 accent-brand-600" checked={wantsAudio} onChange={(e) => setWantsAudio(e.target.checked)} /> {t("adventure.audioInstructions")}</label>
              </div>
              <div className="text-center"><Button variant="child" onClick={() => saveComfort(comfortChoice)}>{t("adventure.toTheMap")}</Button></div>
            </section>
          )}

          {/* ---------------------------------------------- map */}
          {stage === "map" && st && (
            <section className="space-y-5">
              <div className="flex items-center gap-3 rounded-[2rem] bg-white/90 border-[3px] border-white shadow-soft p-4">
                <Owl size={64} mood="explaining" />
                <p className="text-lg sm:text-xl font-extrabold">{st.stars ? t("adventure.mapNext") : t("adventure.mapFirst")}</p>
              </div>
              <div className="relative rounded-[2.5rem] bg-white/50 border-[3px] border-white p-4 sm:p-6 overflow-hidden">
                <svg className="decor absolute inset-0 w-full h-full hidden md:block" viewBox="0 0 1000 420" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M90 110 C220 40 300 220 430 140 S620 40 720 150 S880 330 930 300" stroke="#fff" strokeWidth="18" fill="none" strokeLinecap="round" strokeDasharray="2 30" />
                </svg>
                <ol className="relative grid grid-cols-2 md:grid-cols-3 gap-4 sm:gap-6">
                  {st.worlds.map((w, i) => {
                    const next = decision?.world === w.id || (!decision && st.worlds.findIndex((x) => x.status === "not_started") === i);
                    return (
                      <li key={w.id} className={cn("rounded-[2rem] p-3 text-center border-[3px] bg-white/85", next ? "border-brand-500 shadow-lift" : "border-white")}>
                        <WorldEmblem world={w.id} size={130} done={w.status === "explored"} active={next && !calm} />
                        <p className="font-extrabold leading-tight">{worldTitle(w.id)}</p>
                        <p className="text-xs font-semibold text-ink-soft">{t(`adventure.status_${w.status}`)}</p>
                        {w.optional_games.length > 0 && w.status !== "not_started" && (
                          <Button variant="ghost" size="sm" className="mt-1" onClick={() => nextMission({ requested_game: w.optional_games[0] })}>{t("adventure.bonusMission")}</Button>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                <Button variant="child" onClick={() => nextMission()} loading={busy}><MapIcon className="h-6 w-6" aria-hidden="true" /> {t("adventure.nextMission")}</Button>
              </div>
            </section>
          )}

          {/* ---------------------------------------------- mission */}
          {stage === "mission" && activity && Game && (
            <section className="space-y-4" aria-labelledby="mission-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p id="mission-title" className="inline-flex items-center gap-2 rounded-full bg-white/90 border-2 border-white px-4 py-1.5 font-extrabold shadow-soft">
                  <WorldEmblem world={activity.world as WorldId} size={34} /> {worldTitle(activity.world)}
                </p>
                <Badge tone="purple">{t(`adventure.game_${activity.game}`)}</Badge>
              </div>
              <div className="rounded-[2.25rem] bg-white border-[3px] border-white shadow-lift p-5 sm:p-7 space-y-5" style={{ background: calm ? "#FFFFFF" : WORLD_THEME[activity.world as WorldId]?.card }}>
                <div lang={contentLang} dir={contentLang === "ar" ? "rtl" : "ltr"} className="space-y-4">
                  {!hideInstruction && instruction && (
                    <div className="flex items-start gap-3">
                      <Owl size={56} mood="explaining" className="shrink-0" />
                      <p className="text-2xl sm:text-[1.65rem] font-extrabold leading-snug pt-2">{instruction}</p>
                    </div>
                  )}
                  {/* Reading the written maths task aloud would turn it into the audio format: only offered when audio is a declared accommodation. */}
                  {audioScript && prefs.audio_enabled && (activity.format !== "text" || requiredAcc.includes("audio_instructions")) && (
                    <AudioControls text={audioScript} lang={contentLang} quietMode={false} showTranscript={false} onReplay={() => setReplays((r) => r + 1)} large={activity.format === "audio"} />
                  )}
                  {activity.format === "audio" && !prefs.audio_enabled && (
                    <p className="rounded-2xl bg-bg-yellow p-3 text-sm font-semibold">{t("adventure.audioOff")}</p>
                  )}
                  <Game key={activity.activity_id} activity={activity} lang={contentLang} onAnswer={setAnswer} onTextRevealed={() => setTextRevealed(true)} />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setAssistOpen(true)}><HandHelping className="h-4 w-4" aria-hidden="true" /> {t("adventure.adultHelp")}</Button>
                  <Button variant="ghost" onClick={() => submit("skipped")} disabled={busy}><SkipForward className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("adventure.skip")}</Button>
                  {assist !== "none" && <Badge tone="warm">{t(`adventure.assist_${assist}`)}</Badge>}
                </div>
                <Button variant="child" onClick={() => submit("answered")} disabled={!answer || busy} loading={busy}>{t("adventure.done")}</Button>
              </div>
            </section>
          )}

          {/* ---------------------------------------------- feedback (never reveals the expected answer) */}
          {stage === "feedback" && feedback && (
            <section className="rounded-[2.25rem] bg-white/95 border-[3px] border-white shadow-lift p-7 sm:p-10 text-center space-y-5" aria-live="polite">
              <Owl size={150} mood={feedback.code === "correct" ? "celebrating" : "encouraging"} className="mx-auto" />
              <p lang={contentLang} dir={contentLang === "ar" ? "rtl" : "ltr"} className="text-2xl sm:text-3xl font-extrabold">{feedback.text}</p>
              <p className="inline-flex items-center gap-2 rounded-full bg-sun-100 px-4 py-1.5 font-bold"><Star className="h-5 w-5 text-sun-600" aria-hidden="true" /> {t("adventure.starEarned")}</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button variant="outline" size="lg" onClick={() => setStage("map")}><MapIcon className="h-5 w-5" aria-hidden="true" /> {t("adventure.seeMap")}</Button>
                <Button variant="child" onClick={() => nextMission()} loading={busy}>{t("adventure.continue")}</Button>
              </div>
            </section>
          )}

          {/* ---------------------------------------------- break suggestion / pause */}
          {(stage === "break" || stage === "paused") && (
            <section className="rounded-[2.25rem] bg-white/95 border-[3px] border-white shadow-lift p-7 sm:p-10 text-center space-y-5">
              <Owl size={150} mood="resting" className="mx-auto" />
              <h2 className="text-2xl sm:text-3xl font-extrabold">{t(stage === "break" ? "adventure.breakTitle" : "adventure.pausedTitle")}</h2>
              <p className="text-lg text-ink-soft">{t("adventure.pausedBody")}</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button variant="child" onClick={() => (stage === "break" ? nextMission({ continue_after_break: true }) : (setStage("map"), void apiFetch(`/api/initial-assessment/sessions/${st?.session.id}/resume`, { method: "POST" })))}>
                  <Play className="h-5 w-5 rtl-flip" aria-hidden="true" /> {t("adventure.resume")}
                </Button>
                <Button variant="outline" size="lg" onClick={() => { void pause(); router.push(`/parent/children/${childId}`); }}><Coffee className="h-5 w-5" aria-hidden="true" /> {t("adventure.stopForToday")}</Button>
                <Button variant="ghost" size="lg" onClick={() => setStage("handback")}>{t("adventure.endAdventure")}</Button>
              </div>
            </section>
          )}

          {/* ---------------------------------------------- completion */}
          {stage === "done" && (
            <section className="rounded-[2.25rem] bg-white/95 border-[3px] border-white shadow-lift p-7 sm:p-10 text-center space-y-5">
              <Owl size={180} mood="celebrating" className="mx-auto motion-safe:animate-float" />
              <h2 className="text-3xl sm:text-4xl font-extrabold">{t("adventure.doneTitle", { name })}</h2>
              <p className="text-lg text-ink-soft">{t("adventure.doneBody", { n: st?.stars || 0 })}</p>
              <div className="flex justify-center gap-1" aria-hidden="true">{Array.from({ length: Math.min(12, st?.stars || 0) }).map((_, i) => <Glyph key={i} kind="star" size={34} />)}</div>
              <Button variant="child" onClick={() => setStage("handback")}>{t("adventure.giveBack")}</Button>
            </section>
          )}

          {/* ---------------------------------------------- adult handback */}
          {stage === "handback" && (
            <section className="rounded-[2rem] bg-white border border-line shadow-lift p-6 sm:p-9 space-y-5">
              <p className="text-sm font-bold text-brand-700">{t("adventure.adultSpace")}</p>
              <h2 className="text-2xl font-extrabold">{t("adventure.handbackTitle")}</h2>
              <p className="text-ink-soft">{t("adventure.handbackBody")}</p>
              <Textarea label={t("adventure.parentObservation")} value={parentObs} onChange={(e) => setParentObs(e.target.value)} rows={4} maxLength={1500} />
              <p className="text-xs text-ink-soft">{t("adventure.parentObsPrivacy")}</p>
              <div className="flex flex-wrap gap-3">
                <Button size="lg" onClick={finish} loading={busy}>{t("adventure.seeResults")}</Button>
                <Button variant="outline" size="lg" onClick={() => setStage("map")}>{t("adventure.moreMissions")}</Button>
              </div>
            </section>
          )}
        </div>
      </main>

      <Modal open={assistOpen} onOpenChange={setAssistOpen} title={t("adventure.assistTitle")}>
        <p className="text-sm text-ink-soft mb-3">{t("adventure.assistBody")}</p>
        <div role="radiogroup" className="space-y-2">
          {ASSIST.map((a) => (
            <label key={a} className={cn("flex items-center gap-3 rounded-2xl border-2 p-3 cursor-pointer", assist === a ? "border-brand-600 bg-brand-50" : "border-line")}>
              <input type="radio" name="assist" checked={assist === a} onChange={() => setAssist(a)} className="w-5 h-5 accent-brand-600" />
              <span className="font-semibold">{t(`adventure.assist_${a}`)}</span>
            </label>
          ))}
        </div>
        <div className="mt-4 text-end"><Button onClick={() => setAssistOpen(false)}>{t("adventure.ok")}</Button></div>
      </Modal>
      <AccessibilityPanel prefs={prefs} onChange={persistPrefs} open={a11yOpen} onClose={() => setA11yOpen(false)} />
    </div>
  );
}

export default function AdventurePage() {
  return (
    <Suspense fallback={null}>
      <AdventureInner />
    </Suspense>
  );
}
