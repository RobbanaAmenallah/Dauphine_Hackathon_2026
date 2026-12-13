"use client";

import React from "react";
import { Volume2 } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

export type Block = { component: string; [k: string]: unknown };

const OBJ_COLORS = ["#7565BD", "#66B79B", "#91B9E6", "#25234D"];

export function ExerciseBlock({ b }: { b: Block }) {
  const { t } = useI18n();
  if (b.component === "text_block") return <p className="text-xl font-semibold leading-relaxed">{String(b.text)}</p>;
  if (b.component === "audio_block")
    return (
      <Button variant="secondary" size="sm" onClick={() => { const u = new SpeechSynthesisUtterance(String(b.script)); u.lang = "fr-FR"; window.speechSynthesis?.cancel(); window.speechSynthesis?.speak(u); }}>
        <Volume2 className="size-4" aria-hidden /> {t("studio.listen")}
      </Button>
    );
  if (b.component === "object_groups") {
    const groups = b.groups as number[];
    return (
      <figure aria-label={String(b.label)} className="space-y-1">
        <div className="flex flex-wrap items-center gap-4">
          {groups.map((n, gi) => (
            <div key={gi} className="rounded-2xl border border-dashed border-brand-300 p-2" aria-label={`${t("studio.group")} ${gi + 1}: ${n}`}>
              <svg width={Math.min(n, 6) * 34} height={Math.ceil(n / 6) * 34} role="img" aria-hidden>
                {Array.from({ length: n }).map((_, i) => (
                  <circle key={i} cx={(i % 6) * 34 + 17} cy={Math.floor(i / 6) * 34 + 17} r={13} fill={OBJ_COLORS[gi % 4]} data-testid="obj" />
                ))}
              </svg>
              <div className="text-center text-sm font-bold">{n}</div>
            </div>
          ))}
        </div>
        <figcaption className="text-sm text-ink-soft">{String(b.label)} — {t("studio.colorNote")}</figcaption>
      </figure>
    );
  }
  if (b.component === "step_sequence")
    return (
      <ol className="space-y-2" aria-label={t("studio.stepsLabel")}>
        {(b.steps as string[]).map((s, i) => (
          <li key={i} className="flex items-center gap-3 rounded-xl bg-lavender-50 p-3"><Badge tone="purple">{i + 1}</Badge>{s}</li>
        ))}
      </ol>
    );
  if (b.component === "number_line") {
    const end = Number(b.end);
    const w = 560;
    const x = (v: number) => 20 + (v / end) * (w - 40);
    let pos = Number(b.start);
    const jumps = (b.jumps as number[]).map((j) => { const from = pos; pos += j; return [from, pos]; });
    return (
      <figure aria-label={String(b.label)}>
        <svg viewBox={`0 0 ${w} 90`} className="w-full max-w-xl">
          <line x1={20} x2={w - 20} y1={60} y2={60} stroke="#25234D" strokeWidth={2} />
          {Array.from({ length: end + 1 }).map((_, v) => (<g key={v}><line x1={x(v)} x2={x(v)} y1={54} y2={66} stroke="#25234D" /><text x={x(v)} y={82} fontSize="10" textAnchor="middle">{v}</text></g>))}
          {jumps.map(([a, c], i) => (<path key={i} d={`M${x(a)} 58 Q${(x(a) + x(c)) / 2} 8 ${x(c)} 58`} fill="none" stroke={OBJ_COLORS[i % 4]} strokeWidth={3} strokeDasharray={i ? "6 3" : undefined} />))}
        </svg>
        <figcaption className="text-sm text-ink-soft">{String(b.label)}</figcaption>
      </figure>
    );
  }
  if (b.component === "interactive_counting")
    return (<figure aria-label={String(b.label)}><div className="flex flex-wrap gap-2">{Array.from({ length: Number(b.count) }).map((_, i) => (<span key={i} className="text-2xl" aria-hidden>★</span>))}</div><figcaption className="text-sm text-ink-soft">{t("studio.count")}</figcaption></figure>);
  return null;
}

