"use client";

/**
 * Interactive educational mini-games of the initial assessment.
 *
 * Observation contract: each game reports its current answer through `onAnswer(answer | null)`
 * (null = not ready). The mission frame submits it once; the server checks correctness
 * deterministically (expected answers never reach the browser).
 * Every interaction is tap/click/keyboard based (no drag required, no timer).
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Eye, RotateCcw, Undo2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Button, cn } from "@/components/ui";
import { MathVisual } from "@/components/math-visuals";
import { Glyph, ShapeGlyph } from "./art";

export type Answer = Record<string, unknown>;
export interface PublicActivity {
  activity_id: string;
  world: string;
  game: string;
  difficulty: number;
  format: string;
  reason_code: string;
  objective: { fr: string; ar: string };
  optional?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public: Record<string, any>;
}
export interface GameProps {
  activity: PublicActivity;
  lang: "fr" | "ar";
  onAnswer: (a: Answer | null) => void;
  onTextRevealed?: () => void;
}

const tile =
  "relative grid place-items-center rounded-3xl border-[3px] bg-white p-2 sm:p-3 min-h-[84px] min-w-[84px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-300 hover:-translate-y-0.5";
const tileOn = "border-brand-600 bg-brand-50 shadow-[0_6px_0_0_#49338c]";
const tileOff = "border-line-strong hover:border-brand-300";

function Slots({ items, total, onUndo, onReset }: { items: React.ReactNode[]; total: number; onUndo: () => void; onReset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      <ol className="flex flex-wrap items-center justify-center gap-2" aria-label={t("adventure.yourAnswer")}>
        {Array.from({ length: total }).map((_, i) => (
          <li key={i} className={cn("grid place-items-center w-[74px] h-[74px] rounded-2xl border-[3px] border-dashed", items[i] ? "border-brand-400 bg-brand-50" : "border-line-strong bg-white/70")}>
            <span className="sr-only">{i + 1}</span>
            {items[i] || <span className="text-ink-soft font-extrabold" aria-hidden="true">{i + 1}</span>}
          </li>
        ))}
      </ol>
      <div className="flex justify-center gap-2">
        <Button variant="ghost" size="sm" onClick={onUndo} disabled={!items.length}><Undo2 className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("adventure.undo")}</Button>
        <Button variant="ghost" size="sm" onClick={onReset} disabled={!items.length}><RotateCcw className="h-4 w-4" aria-hidden="true" /> {t("adventure.restart")}</Button>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- World 1 */

export function FindObjectGame({ activity, onAnswer }: GameProps) {
  const { t } = useI18n();
  const [sel, setSel] = useState<string | null>(null);
  const objs = activity.public.objects as { id: string; kind: string; color: string; mark: string }[];
  const cols = objs.length <= 4 ? "grid-cols-2 sm:grid-cols-4" : objs.length <= 6 ? "grid-cols-3" : "grid-cols-3";
  return (
    <div role="radiogroup" aria-label={t("adventure.chooseOne")} className={cn("grid gap-3 sm:gap-4 max-w-xl mx-auto", cols)}>
      {objs.map((o, i) => (
        <button key={o.id} type="button" role="radio" aria-checked={sel === o.id}
          aria-label={t("adventure.objectN", { n: i + 1, color: t(`adventure.color_${o.color}`), mark: t(`adventure.mark_${o.mark}`) })}
          className={cn(tile, sel === o.id ? tileOn : tileOff)} onClick={() => { setSel(o.id); onAnswer({ choice: o.id }); }}>
          <Glyph kind={o.kind} color={o.color} mark={o.mark} size={92} />
          {sel === o.id && <Check className="absolute top-1.5 end-1.5 h-5 w-5 text-brand-700" aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

export function FollowPathGame({ activity, onAnswer }: GameProps) {
  const { t } = useI18n();
  const locs = activity.public.locations as { id: string; kind: string; label: string }[];
  const [seq, setSeq] = useState<string[]>([]);
  const total = activity.public.steps_count as number;
  const update = (next: string[]) => { setSeq(next); onAnswer(next.length ? { sequence: next } : null); };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-xl mx-auto">
        {locs.map((l) => (
          <button key={l.id} type="button" className={cn(tile, "flex-col gap-1", seq.includes(l.id) ? tileOn : tileOff)}
            onClick={() => seq.length < total + 1 && update([...seq, l.id])} disabled={seq.length >= total + 1}>
            <Glyph kind={l.kind} size={60} />
            <span className="text-base font-bold">{l.label}</span>
          </button>
        ))}
      </div>
      <p className="text-center text-sm font-semibold text-ink-soft">{t("adventure.pathHint")}</p>
      <Slots total={Math.max(total, seq.length)} items={seq.map((id) => <Glyph key={id} kind={id} size={52} />)} onUndo={() => update(seq.slice(0, -1))} onReset={() => update([])} />
    </div>
  );
}

/* --------------------------------------------------------------- World 2 */

export function SequenceRecallGame({ activity, onAnswer }: GameProps) {
  const { t } = useI18n();
  const seqShown = activity.public.sequence as { kind: string; label: string }[];
  const options = activity.public.options as { kind: string; label: string }[];
  const [phase, setPhase] = useState<"study" | "recall">("study");
  const [picked, setPicked] = useState<string[]>([]);
  const [views, setViews] = useState(1);
  const update = (n: string[]) => { setPicked(n); onAnswer(n.length ? { sequence: n, study_views: views } : null); };
  if (phase === "study") {
    return (
      <div className="space-y-5 text-center">
        <p className="font-bold text-ink-soft">{t("adventure.lookCarefully")}</p>
        <ol className="flex flex-wrap justify-center gap-3">
          {seqShown.map((s, i) => (
            <li key={i} className="grid place-items-center rounded-3xl bg-white border-[3px] border-sky-300 p-2"><Glyph kind={s.kind} size={78} title={s.label} /></li>
          ))}
        </ol>
        <Button variant="child" onClick={() => setPhase("recall")}>{t("adventure.ready")}</Button>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <Slots total={seqShown.length} items={picked.map((k, i) => <Glyph key={i} kind={k} size={52} />)} onUndo={() => update(picked.slice(0, -1))} onReset={() => update([])} />
      <div className="flex flex-wrap justify-center gap-3">
        {options.map((o) => (
          <button key={o.kind} type="button" aria-label={o.label} className={cn(tile, picked.includes(o.kind) ? "opacity-40 border-line" : tileOff)}
            disabled={picked.includes(o.kind) || picked.length >= seqShown.length} onClick={() => update([...picked, o.kind])}>
            <Glyph kind={o.kind} size={64} />
          </button>
        ))}
      </div>
      <div className="text-center">
        <Button variant="ghost" size="sm" onClick={() => { setViews(views + 1); setPhase("study"); update([]); }}>
          <Eye className="h-4 w-4" aria-hidden="true" /> {t("adventure.lookAgain")}
        </Button>
      </div>
    </div>
  );
}

export function MemoryPairsGame({ activity, onAnswer }: GameProps) {
  const { t } = useI18n();
  const cards = activity.public.cards as { id: string; kind: string; label: string }[];
  const [open, setOpen] = useState<string[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [flips, setFlips] = useState(0);
  const seen = useRef<Set<string>>(new Set());
  const [repeated, setRepeated] = useState(0);
  const pairs = cards.length / 2;
  useEffect(() => {
    onAnswer({ pairs_found: found.length / 2, flips, repeated_selections: repeated, completed: found.length === cards.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, flips]);
  const flip = (c: { id: string; kind: string }) => {
    if (open.length === 2 || open.includes(c.id) || found.includes(c.id)) return;
    if (seen.current.has(c.id)) setRepeated((r) => r + 1);
    seen.current.add(c.id);
    const next = [...open, c.id];
    setOpen(next);
    setFlips((f) => f + 1);
    if (next.length === 2) {
      const [a, b] = next.map((id) => cards.find((x) => x.id === id)!);
      window.setTimeout(() => {
        if (a.kind === b.kind) setFound((f) => [...f, a.id, b.id]);
        setOpen([]);
      }, 900);
    }
  };
  const cols = activity.public.columns === 3 ? "grid-cols-3" : "grid-cols-4";
  return (
    <div className="space-y-4">
      <p className="text-center font-bold text-ink-soft" aria-live="polite">{t("adventure.pairsFound", { n: found.length / 2, total: pairs })}</p>
      <div className={cn("grid gap-3 max-w-lg mx-auto", cols)}>
        {cards.map((c, i) => {
          const show = open.includes(c.id) || found.includes(c.id);
          return (
            <button key={c.id} type="button" onClick={() => flip(c)} aria-label={show ? c.label : t("adventure.cardN", { n: i + 1 })}
              className={cn("aspect-square rounded-3xl border-[3px] grid place-items-center transition-all cursor-pointer focus-visible:ring-4 focus-visible:ring-brand-300",
                found.includes(c.id) ? "bg-mint-100 border-mint-300" : show ? "bg-white border-brand-400" : "bg-gradient-to-br from-sky-200 to-brand-200 border-white shadow-soft")}>
              {show ? <Glyph kind={c.kind} size={56} /> : <span className="text-2xl" aria-hidden="true">?</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- World 3 */

export function ShapeMatchGame({ activity, onAnswer }: GameProps) {
  const { t } = useI18n();
  const target = activity.public.target;
  const opts = activity.public.options as { id: string; shape: string; rotation: number; mirror: boolean; size: string }[];
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <div className="mx-auto w-fit rounded-3xl border-[3px] border-dashed border-brand-300 bg-white px-6 py-3 text-center">
        <p className="text-sm font-bold text-ink-soft">{t("adventure.model")}</p>
        <ShapeGlyph {...target} px={104} title={t("adventure.model")} />
      </div>
      <div role="radiogroup" aria-label={t("adventure.chooseOne")} className="flex flex-wrap justify-center gap-3">
        {opts.map((o, i) => (
          <button key={o.id} type="button" role="radio" aria-checked={sel === o.id} aria-label={t("adventure.optionN", { n: i + 1 })}
            className={cn(tile, sel === o.id ? tileOn : tileOff)} onClick={() => { setSel(o.id); onAnswer({ choice: o.id }); }}>
            <ShapeGlyph {...o} px={88} />
          </button>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- World 4 */

export function SchoolbagGame({ activity, onAnswer }: GameProps) {
  const { t } = useI18n();
  const items = activity.public.items as { kind: string; label: string }[];
  const [sel, setSel] = useState<string[]>([]);
  const toggle = (k: string) => {
    const n = sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k];
    setSel(n);
    onAnswer(n.length ? { selected: n } : null);
  };
  return (
    <div className="grid md:grid-cols-[1fr_200px] gap-5 items-start">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {items.map((it) => (
          <button key={it.kind} type="button" aria-pressed={sel.includes(it.kind)} className={cn(tile, "flex-col gap-1", sel.includes(it.kind) ? tileOn : tileOff)} onClick={() => toggle(it.kind)}>
            <Glyph kind={it.kind} size={60} />
            <span className="text-sm font-bold text-center leading-tight">{it.label}</span>
          </button>
        ))}
      </div>
      <div className="rounded-[2rem] border-[3px] border-mint-300 bg-mint-50 p-4 text-center" aria-live="polite">
        <Glyph kind="pack_bag" size={72} />
        <p className="font-extrabold">{t("adventure.inTheBag", { n: sel.length })}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-1">{sel.map((k) => <Glyph key={k} kind={k} size={34} />)}</div>
      </div>
    </div>
  );
}

export function StoryOrderGame({ activity, onAnswer }: GameProps) {
  const events = activity.public.events as { kind: string; label: string }[];
  const [seq, setSeq] = useState<string[]>([]);
  const update = (n: string[]) => { setSeq(n); onAnswer(n.length === events.length ? { sequence: n } : null); };
  return (
    <div className="space-y-5">
      <Slots total={events.length} items={seq.map((k) => <Glyph key={k} kind={k} size={52} />)} onUndo={() => update(seq.slice(0, -1))} onReset={() => update([])} />
      <div className="flex flex-wrap justify-center gap-3">
        {events.map((e) => (
          <button key={e.kind} type="button" className={cn(tile, "flex-col gap-1 w-36", seq.includes(e.kind) ? "opacity-40 border-line" : tileOff)}
            disabled={seq.includes(e.kind)} onClick={() => update([...seq, e.kind])}>
            <Glyph kind={e.kind} size={64} />
            <span className="text-sm font-bold text-center leading-tight">{e.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- World 5 */

export function ConnectStarsGame({ activity, onAnswer }: GameProps) {
  const { t } = useI18n();
  const pts = activity.public.points as { n: number; x: number; y: number }[];
  const [seq, setSeq] = useState<number[]>([]);
  const [misses, setMisses] = useState(0);
  const update = (n: number[], m = misses) => { setSeq(n); onAnswer(n.length === pts.length ? { sequence: n, interaction_errors: m } : null); };
  const byN = useMemo(() => Object.fromEntries(pts.map((p) => [p.n, p])), [pts]);
  return (
    <div className="space-y-3">
      <div className="mx-auto max-w-xl rounded-[2rem] bg-white border-[3px] border-candy-200 p-2" dir="ltr">
        <svg viewBox="0 0 100 100" className="w-full h-auto touch-manipulation" onClick={(e) => { if ((e.target as Element).tagName === "svg") { const m = misses + 1; setMisses(m); update(seq, m); } }}
          role="group" aria-label={t("adventure.starsBoard")}>
          {seq.slice(1).map((n, i) => (
            <line key={i} x1={byN[seq[i]].x} y1={byN[seq[i]].y} x2={byN[n].x} y2={byN[n].y} stroke="#6941C6" strokeWidth="1.6" strokeLinecap="round" />
          ))}
          {pts.map((p) => {
            const done = seq.includes(p.n);
            return (
              <g key={p.n} role="button" tabIndex={0} aria-label={t("adventure.starN", { n: p.n })} aria-pressed={done}
                onClick={(e) => { e.stopPropagation(); if (!done) update([...seq, p.n]); }}
                onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !done) { e.preventDefault(); update([...seq, p.n]); } }}
                className="cursor-pointer focus:outline-none [&:focus-visible>circle:first-child]:stroke-brand-400">
                <circle cx={p.x} cy={p.y} r="7.5" fill="transparent" stroke="transparent" strokeWidth="2" />
                <polygon points={Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 2.4 : 5.4; return `${(p.x + r * Math.cos(a)).toFixed(2)},${(p.y + r * Math.sin(a)).toFixed(2)}`; }).join(" ")}
                  fill={done ? "#FFD66B" : "#fff"} stroke="#243047" strokeWidth="0.8" />
                <text x={p.x} y={p.y + 10.5} fontSize="5" textAnchor="middle" fontWeight="800" fill="#243047">{p.n}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex justify-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => update(seq.slice(0, -1))} disabled={!seq.length}><Undo2 className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("adventure.undo")}</Button>
        <Button variant="ghost" size="sm" onClick={() => update([])} disabled={!seq.length}><RotateCcw className="h-4 w-4" aria-hidden="true" /> {t("adventure.restart")}</Button>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- World 6 */

function AddGroups({ object, a, b }: { object: string; a: number; b: number }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-3" dir="ltr">
      {[a, b].map((n, gi) => (
        <React.Fragment key={gi}>
          {gi === 1 && <span className="text-4xl font-extrabold text-brand-700" aria-hidden="true">+</span>}
          <div className="flex flex-wrap justify-center gap-1 max-w-[260px] rounded-3xl border-[3px] border-dashed border-line-strong bg-white p-3">
            {Array.from({ length: n }).map((_, i) => <Glyph key={i} kind={object} size={46} />)}
          </div>
        </React.Fragment>
      ))}
    </div>
  );
}

function Choices({ choices, onAnswer }: { choices: { id: string; label: string }[]; onAnswer: (a: Answer) => void }) {
  const { t } = useI18n();
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div role="radiogroup" aria-label={t("adventure.chooseOne")} className="flex flex-wrap justify-center gap-3" dir="ltr">
      {choices.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={sel === c.id} onClick={() => { setSel(c.id); onAnswer({ choice: c.id }); }}
          className={cn(tile, "min-w-[92px] text-3xl font-extrabold", sel === c.id ? tileOn : tileOff)}>{c.label}</button>
      ))}
    </div>
  );
}

export function MathTaskGame({ activity, onAnswer, onTextRevealed }: GameProps) {
  const { t } = useI18n();
  const p = activity.public;
  const [step, setStep] = useState(0);
  const [basket, setBasket] = useState<number[]>([]);
  const [revealed, setRevealed] = useState<boolean>(p.show_text !== false);
  const instr = <p className="text-2xl sm:text-[1.7rem] leading-relaxed font-bold text-center">{p.instruction}</p>;

  if (p.format === "manipulation") {
    const toggle = (i: number) => {
      const n = basket.includes(i) ? basket.filter((x) => x !== i) : [...basket, i];
      setBasket(n);
      onAnswer(n.length ? { count: n.length } : null);
    };
    return (
      <div className="space-y-5">
        {instr}
        <div className="grid md:grid-cols-[1fr_220px] gap-4 items-start">
          <div className="flex flex-wrap justify-center gap-2 rounded-3xl bg-white/80 border-[3px] border-line p-3">
            {Array.from({ length: p.pool as number }).map((_, i) => (
              <button key={i} type="button" aria-pressed={basket.includes(i)} aria-label={t("adventure.objectToMove", { n: i + 1 })}
                onClick={() => toggle(i)} className={cn("rounded-2xl p-1 border-[3px] transition-all cursor-pointer", basket.includes(i) ? "opacity-25 border-transparent" : "border-transparent hover:border-brand-300")}>
                <Glyph kind={p.object} size={54} />
              </button>
            ))}
          </div>
          <div className="rounded-[2rem] border-[3px] border-sun-500 bg-bg-yellow p-3 text-center" aria-live="polite">
            <p className="font-extrabold">{t("adventure.basket")}</p>
            <div className="flex flex-wrap justify-center gap-1 min-h-[60px]">{basket.map((i) => (
              <button key={i} type="button" onClick={() => toggle(i)} aria-label={t("adventure.takeBack")} className="cursor-pointer"><Glyph kind={p.object} size={34} /></button>
            ))}</div>
            <p className="text-3xl font-extrabold" dir="ltr">{basket.length}</p>
          </div>
        </div>
      </div>
    );
  }
  if (p.format === "audio") {
    return (
      <div className="space-y-5 text-center">
        <p className="text-lg font-bold text-ink-soft">{t("adventure.listenThenChoose")}</p>
        {revealed ? instr : (
          <Button variant="ghost" size="sm" onClick={() => { setRevealed(true); onTextRevealed?.(); }}><Eye className="h-4 w-4" aria-hidden="true" /> {t("adventure.showText")}</Button>
        )}
        <Choices choices={p.choices} onAnswer={onAnswer} />
      </div>
    );
  }
  if (p.format === "steps") {
    const steps = p.steps as string[];
    return (
      <div className="space-y-4">
        <p className="text-xl font-bold text-center">{p.context}</p>
        <ol className="space-y-2 max-w-xl mx-auto">
          {steps.slice(0, step + 1).map((s, i) => (
            <li key={i} className="flex gap-3 items-start rounded-2xl bg-white border-2 border-line p-3">
              <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-brand-600 text-white font-extrabold">{i + 1}</span>
              <span className="text-lg font-semibold">{s}</span>
            </li>
          ))}
        </ol>
        {step < steps.length - 1 ? (
          <div className="text-center"><Button variant="soft" onClick={() => setStep(step + 1)}>{t("adventure.nextStep")}</Button></div>
        ) : (
          <>{instr}<Choices choices={p.choices} onAnswer={onAnswer} /></>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {instr}
      {p.format === "illustration" && p.visual && (
        <div className="rounded-3xl bg-white border-[3px] border-line p-4">
          {p.visual.type === "add_groups" ? <AddGroups object={p.visual.object} a={p.visual.a} b={p.visual.b} /> : <MathVisual visual={p.visual} />}
        </div>
      )}
      <Choices choices={p.choices} onAnswer={onAnswer} />
    </div>
  );
}

export const GAME_COMPONENTS: Record<string, React.ComponentType<GameProps>> = {
  find_object: FindObjectGame, follow_path: FollowPathGame, sequence_recall: SequenceRecallGame, memory_pairs: MemoryPairsGame,
  shape_match: ShapeMatchGame, schoolbag: SchoolbagGame, story_order: StoryOrderGame, connect_stars: ConnectStarsGame, math_task: MathTaskGame,
};
