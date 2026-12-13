"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { HelpCircle, LogOut, PauseCircle, SlidersHorizontal } from "lucide-react";
import { apiFetch, getStoredToken } from "@/lib/api";
import { useErrorText, useI18n } from "@/lib/i18n";
import { A11yPrefs, AccessibilityPanel, Badge, Button, Card, DEFAULT_A11Y, Input, MathText, cn } from "@/components/ui";
import { AudioControls, GuideCharacter, MathVisual } from "@/components/math-visuals";
import { Owl } from "@/components/illustrations";
import { GameEnvironment } from "@/components/scenery";
import { getChildToken } from "@/lib/child-session";

interface ChildExercise {
  title?: string;
  instruction?: string;
  audio_script?: string;
  language?: "fr" | "ar";
  visual?: Record<string, unknown> | null;
  steps?: string[];
  hints?: string[];
  response?: { placeholder?: string };
}

function SupervisedChildHomeworkInner() {
  const { variantId } = useParams<{ variantId: string }>();
  const router = useRouter();
  const { t } = useI18n();
  const errorText = useErrorText();
  // Supervised on the parent's device (parent session) or opened from the child's own login (identifier + code).
  const [viaParent, setViaParent] = useState(true);
  const [data, setData] = useState<{ exercise: ChildExercise; child?: { pseudonym: string; avatar?: string }; accessibility?: Partial<A11yPrefs> } | null>(null);
  const [prefs, setPrefs] = useState<A11yPrefs>(DEFAULT_A11Y);
  const [a11yOpen, setA11yOpen] = useState(false);
  const [answer, setAnswer] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const parentSession = Boolean(getStoredToken());
        setViaParent(parentSession);
        const res = parentSession
          ? await apiFetch<NonNullable<typeof data>>(`/api/variants/${variantId}?view=child`)
          : await apiFetch<NonNullable<typeof data>>(`/api/child-space/variants/${variantId}`, { token: getChildToken() });
        setData(res);
        if (res.accessibility) setPrefs({ ...DEFAULT_A11Y, ...res.accessibility });
      } catch (err) {
        toast.error(errorText(err));
        router.push(getStoredToken() ? "/parent/homework" : "/child");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantId]);

  const exercise = data?.exercise;
  const child = data?.child;
  const lang = exercise?.language === "ar" ? "ar" : "fr";

  if (!exercise) {
    return (
      <div className="min-h-screen grid place-items-center bg-surface" role="status">
        <Owl size={96} mood="thinking" />
        <span className="sr-only">{t("common.loading")}</span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative isolate min-h-screen flex flex-col",
        prefs.quiet_mode && "calm-mode",
        prefs.high_contrast && "a11y-high-contrast",
        prefs.comfortable_spacing && "a11y-spacing",
        (prefs.reduced_motion || prefs.quiet_mode) && "a11y-reduced-motion",
      )}
    >
      <GameEnvironment theme="story" calm={prefs.quiet_mode} />
      <header className="bg-white/85 backdrop-blur-md border-b border-white px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-10 shadow-soft">
        <div className="flex items-center gap-3 min-w-0">
          {prefs.show_guide && <GuideCharacter avatar={child?.avatar || "owl"} size={40} />}
          <div className="min-w-0">
            <p className="font-extrabold truncate" lang={lang} dir="auto">
              {exercise.title}
            </p>
            <p className="text-xs text-ink-soft">{t("child.activityOf", { name: child?.pseudonym || "" })}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setA11yOpen(true)} aria-label={t("a11y.open")}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">{t("a11y.short")}</span>
          </Button>
          {viaParent ? (
            <Button variant="ghost" size="sm" onClick={() => router.push(`/parent/homework/${variantId}`)}>
              <LogOut className="h-4 w-4 rtl-flip" aria-hidden="true" /> <span className="hidden sm:inline">{t("child.adultExit")}</span>
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => router.push("/child")}>
              <LogOut className="h-4 w-4 rtl-flip" aria-hidden="true" /> <span className="hidden sm:inline">{t("childSpace.myHome")}</span>
            </Button>
          )}
        </div>
      </header>

      <main id="main" className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-2xl">
          {paused ? (
            <Card className="p-8 sm:p-10 text-center space-y-6 rounded-[2.25rem] bg-bg-lavender border-[3px] border-white shadow-lift">
              <Owl size={130} mood="resting" className="mx-auto" />
              <h2 className="text-3xl font-extrabold">{t("child.pausedTitle")}</h2>
              <p className="text-lg text-ink-soft">{t("child.pausedBodyHomework")}</p>
              <Button variant="child" onClick={() => setPaused(false)}>
                {t("child.resume")}
              </Button>
            </Card>
          ) : !done ? (
            <Card className="p-6 sm:p-9 space-y-6 rounded-[2.25rem] border-[3px] border-white shadow-lift">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="sage">{t("child.noTimer")}</Badge>
                <Button variant="secondary" size="sm" onClick={() => setPaused(true)}>
                  <PauseCircle className="h-4 w-4" aria-hidden="true" /> {t("child.pause")}
                </Button>
              </div>
              <div className="flex items-start gap-4">
                {prefs.show_guide && <Owl size={72} mood={showHint ? "explaining" : "thinking"} className="decor shrink-0 hidden sm:block" />}
                <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="flex-1" style={{ fontSize: `${Math.round(24 * prefs.text_scale)}px` }}>
                  <MathText as="p" text={exercise.instruction} className="font-bold leading-relaxed block" />
                </div>
              </div>

              <AudioControls text={exercise.audio_script || exercise.instruction} lang={lang} quietMode={prefs.quiet_mode} showTranscript={prefs.show_transcript} large />

              {exercise.visual && (
                <div className="rounded-3xl bg-bg-cream border-2 border-line p-4 overflow-x-auto">
                  <MathVisual visual={exercise.visual as never} />
                </div>
              )}

              {!!exercise.steps?.length && (
                <ol className="space-y-3" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
                  {exercise.steps.map((s, i) => (
                    <li key={i} className="flex gap-3 text-lg">
                      <span className="grid place-items-center w-9 h-9 rounded-full bg-brand-600 text-white font-bold shrink-0">{i + 1}</span>
                      <MathText text={s} className="pt-1" />
                    </li>
                  ))}
                </ol>
              )}

              <Input label={t("child.yourAnswer")} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={exercise.response?.placeholder || t("child.writeAnswer")} className="text-2xl py-4" dir="auto" />

              {showHint && (
                <div role="status" className="rounded-3xl bg-sun-50 border-2 border-sun-300 p-5 text-lg" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
                  <strong>{t("child.hintTitle")}</strong> <MathText text={exercise.hints?.[0] || t("child.hintBody")} />
                </div>
              )}

              <div className="pt-4 space-y-3 border-t border-line">
                <Button variant="child" className="w-full" disabled={!answer.trim()} onClick={() => setDone(true)}>
                  {t("child.finishedButton")}
                </Button>
                <Button variant="soft" size="lg" onClick={() => setShowHint(true)} disabled={showHint} className="w-full sm:w-auto">
                  <HelpCircle className="h-5 w-5" aria-hidden="true" /> {t("child.help")}
                </Button>
              </div>
            </Card>
          ) : (
            <Card className="p-8 sm:p-10 text-center space-y-6 rounded-[2.25rem] bg-bg-mint border-[3px] border-mint-300 shadow-lift">
              <Owl size={140} mood="celebrating" className="mx-auto" />
              <h1 className="text-3xl font-extrabold">{t("child.workDone", { name: child?.pseudonym || "" })}</h1>
              <p className="text-lg text-ink-soft">
                {t("child.yourProposal")} <bdi dir="auto" className="font-extrabold text-ink">{answer}</bdi>
              </p>
              <div className="rounded-3xl bg-brand-50 border border-brand-200 p-5 space-y-3">
                <p className="text-lg font-bold">{t("child.handback")}</p>
                {viaParent ? (
                  <Button size="lg" onClick={() => router.push(`/parent/homework/${variantId}?childAnswer=${encodeURIComponent(answer)}`)}>
                    {t("child.toParentConfirm")}
                  </Button>
                ) : (
                  <Button size="lg" variant="outline" onClick={() => router.push("/child")}>
                    {t("childSpace.myHome")}
                  </Button>
                )}
              </div>
            </Card>
          )}
        </div>
      </main>

      <AccessibilityPanel prefs={prefs} onChange={setPrefs} open={a11yOpen} onClose={() => setA11yOpen(false)} />
    </div>
  );
}

export default function SupervisedChildHomeworkPage() {
  return (
    <Suspense fallback={<div className="min-h-screen grid place-items-center bg-surface"><Owl size={96} mood="thinking" /></div>}>
      <SupervisedChildHomeworkInner />
    </Suspense>
  );
}
