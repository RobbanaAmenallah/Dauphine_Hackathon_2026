"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pause, Play } from "lucide-react";
import { Button, Card, ErrorState, Input, PageSkeleton } from "@/components/ui";
import { ExerciseBlock, type Block } from "@/components/exercise-blocks";
import { SceneBackground } from "@/components/scenery";
import { ApiError, apiFetch } from "@/lib/api";
import { getChildToken, setChildToken } from "@/lib/child-session";
import { useI18n } from "@/lib/i18n";

interface Exercise { exercise_id: string; question: string; blocks: Block[]; hints: string[] }
interface View { exercise: Exercise | null; display: { font_size: string; line_spacing: number }; paused: boolean }

const FONT: Record<string, string> = { normal: "1.125rem", large: "1.375rem", xlarge: "1.75rem" };

/** Child's own space: calm, encouraging, no scores, no ranking, no correction key. */
export default function ChildAdaptivePage() {
  const { t } = useI18n();
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);
  const [answer, setAnswer] = useState("");
  const [hints, setHints] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [resting, setResting] = useState(false);

  const load = useCallback(async () => {
    const token = getChildToken();
    if (!token) { router.replace("/child/login"); return; }
    try { setView(await apiFetch<View>("/api/adaptive/child/exercise", { token })); setFailed(false); }
    catch (e) { if (e instanceof ApiError && e.status === 401) { setChildToken(null); router.replace("/child/login"); return; } setFailed(true); }
  }, [router]);
  useEffect(() => { void load(); }, [load]);

  const send = async () => {
    if (!view?.exercise || busy) return;
    setBusy(true);
    try {
      const r = await apiFetch<{ feedback: string }>("/api/adaptive/child/answer", {
        method: "POST", token: getChildToken(),
        json: { exercise_id: view.exercise.exercise_id, answer, hints_used: hints, idempotency_key: `child-${view.exercise.exercise_id}` },
      });
      setFeedback(r.feedback); setAnswer(""); setHints(0); await load();
    } catch { setFailed(true); } finally { setBusy(false); }
  };

  const ex = view?.exercise;
  return (
    <div className="relative isolate min-h-screen">
      <SceneBackground variant="hero" fixed />
      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6" style={{ fontSize: FONT[view?.display.font_size ?? "normal"], lineHeight: view?.display.line_spacing ?? 1.6 }}>
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold">{t("adaptive.title")}</h1>
          <Link href="/child" className="underline text-sm">{t("adaptive.back")}</Link>
        </div>
        {failed ? <ErrorState title={t("adaptive.error")} onRetry={() => void load()} /> : !view ? <PageSkeleton /> : resting ? (
          <Card className="space-y-4 text-center"><p>{t("adaptive.pauseText")}</p>
            <Button onClick={() => setResting(false)}><Play className="size-4" aria-hidden /> {t("adaptive.resume")}</Button></Card>
        ) : !ex ? (
          <Card><p>{view.paused ? t("adaptive.paused") : t("adaptive.none")}</p></Card>
        ) : (
          <Card className="space-y-5">
            {ex.blocks.map((b, i) => <ExerciseBlock key={i} b={b} />)}
            {ex.hints.length > 0 && (
              <div><Button variant="ghost" onClick={() => setHints((h) => Math.min(h + 1, ex.hints.length))}>{t("adaptive.hint")}</Button>
                <ul>{ex.hints.slice(0, hints).map((h, i) => <li key={i}>• {h}</li>)}</ul></div>)}
            <form className="flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <label className="grow"><span className="font-semibold">{t("adaptive.answer")}</span>
                <Input value={answer} onChange={(e) => setAnswer(e.target.value)} inputMode="numeric" autoComplete="off" /></label>
              <Button type="submit" size="lg" loading={busy} disabled={!answer.trim()}>{t("adaptive.send")}</Button>
            </form>
            <Button variant="ghost" onClick={() => setResting(true)}><Pause className="size-4" aria-hidden /> {t("adaptive.pause")}</Button>
          </Card>
        )}
        {feedback && <div role="status" className="rounded-2xl bg-mint-50 p-4 font-semibold">{feedback}</div>}
      </main>
    </div>
  );
}
