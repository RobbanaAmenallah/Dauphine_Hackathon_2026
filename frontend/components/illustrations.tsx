/**
 * Original SVG illustration system (no external images).
 * - `Owl`: the recurring friendly guide, with 6 expressions.
 * - `Island`: illustrated islands of the learning adventure.
 * - `Illustration`: scene illustrations for pages and empty states.
 * All illustrations are decorative unless a `title` is given.
 */
import React from "react";

export type OwlMood =
  | "welcome"
  | "happy"
  | "curious"
  | "thinking"
  | "explaining"
  | "encouraging"
  | "celebrating"
  | "resting"
  | "listening"
  | "helping";

const INK = "#243047";
const WING = "#80D4B2";
const WING_DARK = "#3FAE84";
const SCARF = "#FFD66B";

/**
 * "Plume", the platform's recurring guide: a small violet owl with mint wings and a sunshine scarf.
 * Ten expressive states, always kind; it never judges or diagnoses.
 */
export function Owl({
  mood = "welcome",
  size = 120,
  className,
  title,
  color = "#6941C6",
}: {
  mood?: OwlMood;
  size?: number;
  className?: string;
  title?: string;
  color?: string;
}) {
  const closed = mood === "resting";
  const happy = mood === "celebrating" || mood === "encouraging" || mood === "happy";
  const lookUp = mood === "thinking" || mood === "curious";
  const wingsUp = mood === "celebrating" || mood === "happy";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {/* soft halo */}
      <circle cx="70" cy="74" r="60" fill="#EEE7FF" />
      {(mood === "celebrating" || mood === "happy") && (
        <g>
          <rect x="18" y="30" width="7" height="12" rx="2" fill="#FFD66B" transform="rotate(-25 21 36)" />
          <rect x="112" y="26" width="7" height="12" rx="2" fill="#80D4B2" transform="rotate(20 115 32)" />
          <circle cx="28" cy="70" r="4" fill="#F5A9D0" />
          <circle cx="116" cy="64" r="4" fill="#7EC8F5" />
          <path d="M106 44 l3 6 6 1 -4.5 4 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4 6 -1z" fill="#FFD66B" />
          <path d="M24 46 l2 4 4 .6 -3 2.8 .7 4 -3.7 -2 -3.7 2 .7 -4 -3 -2.8 4 -.6z" fill="#FFB59D" />
        </g>
      )}
      {mood === "thinking" && (
        <g>
          <circle cx="112" cy="34" r="13" fill="#FFFFFF" stroke={INK} strokeWidth="2" />
          <text x="112" y="40" textAnchor="middle" fontSize="17" fontWeight="800" fill="#6941C6" fontFamily="sans-serif">?</text>
          <circle cx="100" cy="52" r="4" fill="#FFFFFF" stroke={INK} strokeWidth="1.6" />
        </g>
      )}
      {mood === "curious" && (
        <g>
          <circle cx="114" cy="32" r="12" fill="#FFF5D6" stroke={INK} strokeWidth="2" />
          <path d="M114 25 v8 M114 38 v1" stroke="#C98A00" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {mood === "resting" && (
        <g fill="#6941C6" fontFamily="sans-serif" fontWeight="800">
          <text x="104" y="40" fontSize="14">z</text>
          <text x="114" y="28" fontSize="18">z</text>
        </g>
      )}
      {/* feet */}
      <path d="M56 122 q-4 6 -10 6 M56 122 q0 7 -2 9 M56 122 q4 6 8 7" stroke="#FF9860" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M84 122 q4 6 10 6 M84 122 q0 7 2 9 M84 122 q-4 6 -8 7" stroke="#FF9860" strokeWidth="4" strokeLinecap="round" fill="none" />
      {/* body */}
      <path d="M70 26 C40 26 30 52 30 80 C30 108 46 126 70 126 C94 126 110 108 110 80 C110 52 100 26 70 26 Z" fill={color} stroke={INK} strokeWidth="3" />
      {/* ear tufts */}
      <path d="M42 40 L36 18 L56 32 Z" fill={color} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M98 40 L104 18 L84 32 Z" fill={color} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      {/* belly with feather marks */}
      <path d="M70 76 C52 76 46 92 46 102 C46 116 56 122 70 122 C84 122 94 116 94 102 C94 92 88 76 70 76 Z" fill="#FFF4D1" />
      <path d="M60 98 q4 4 8 0 M72 98 q4 4 8 0 M64 109 q4 4 8 0" stroke="#C98A00" strokeWidth="2" fill="none" strokeLinecap="round" />
      {/* wings (mint) */}
      {mood === "welcome" ? (
        <path d="M108 70 C122 58 128 44 126 36 C118 42 110 50 104 62 Z" fill={WING} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      ) : wingsUp ? (
        <>
          <path d="M108 72 C124 60 130 44 128 34 C118 44 110 54 104 64 Z" fill={WING} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M32 72 C16 60 10 44 12 34 C22 44 30 54 36 64 Z" fill={WING} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        </>
      ) : mood === "helping" ? (
        <path d="M106 78 C122 80 128 70 130 62 C120 64 112 68 102 72 Z" fill={WING} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      ) : (
        <path d="M106 76 C116 86 114 104 104 112 C102 98 100 88 100 78 Z" fill={WING} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      )}
      {!wingsUp && (
        <path d="M34 76 C24 86 26 104 36 112 C38 98 40 88 40 78 Z" fill={WING} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      )}
      {!wingsUp && <path d="M31 92 q3 6 6 8" stroke={WING_DARK} strokeWidth="2" fill="none" strokeLinecap="round" />}
      {/* eyes */}
      <circle cx="55" cy="56" r="15" fill="#FFFFFF" stroke={INK} strokeWidth="3" />
      <circle cx="85" cy="56" r="15" fill="#FFFFFF" stroke={INK} strokeWidth="3" />
      {closed ? (
        <>
          <path d="M46 58 q9 7 18 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M76 58 q9 7 18 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      ) : happy ? (
        <>
          <path d="M46 59 q9 -9 18 0" stroke={INK} strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M76 59 q9 -9 18 0" stroke={INK} strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx={lookUp ? 58 : 56} cy={lookUp ? 51 : 57} r={mood === "curious" ? 7.5 : 6.5} fill={INK} />
          <circle cx={lookUp ? 88 : 86} cy={lookUp ? 51 : 57} r={mood === "curious" ? 7.5 : 6.5} fill={INK} />
          <circle cx={lookUp ? 60 : 58} cy={lookUp ? 49 : 55} r="2.2" fill="#FFFFFF" />
          <circle cx={lookUp ? 90 : 88} cy={lookUp ? 49 : 55} r="2.2" fill="#FFFFFF" />
        </>
      )}
      {/* cheeks */}
      <ellipse cx="44" cy="72" rx="5" ry="3" fill="#F5A9D0" opacity="0.9" />
      <ellipse cx="96" cy="72" rx="5" ry="3" fill="#F5A9D0" opacity="0.9" />
      {/* beak */}
      {mood === "celebrating" || mood === "explaining" || mood === "happy" ? (
        <path d="M63 66 L77 66 L70 78 Z" fill="#FF9860" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      ) : (
        <path d="M64 66 L76 66 L70 75 Z" fill="#FF9860" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      )}
      {/* sunshine scarf: the signature accessory */}
      <path d="M44 80 q26 12 52 0 l-2 8 q-24 10 -48 0 z" fill={SCARF} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M84 86 l6 16 l-8 -2 z" fill={SCARF} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      {/* accessories */}
      {mood === "explaining" && (
        <g transform="translate(96 86) rotate(-12)">
          <rect x="0" y="0" width="30" height="22" rx="3" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
          <line x1="15" y1="2" x2="15" y2="20" stroke={INK} strokeWidth="2" />
          <line x1="4" y1="7" x2="12" y2="7" stroke="#6941C6" strokeWidth="2" />
          <line x1="18" y1="7" x2="26" y2="7" stroke="#80D4B2" strokeWidth="2" />
          <line x1="4" y1="13" x2="11" y2="13" stroke="#6941C6" strokeWidth="2" />
        </g>
      )}
      {mood === "encouraging" && (
        <path d="M112 90 c-4 -6 -12 -3 -10 3 c1 4 10 10 10 10 s9 -6 10 -10 c2 -6 -6 -9 -10 -3z" fill="#F5A9D0" stroke={INK} strokeWidth="2" />
      )}
      {mood === "listening" && (
        <g>
          <path d="M38 48 C38 18 102 18 102 48" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" />
          <rect x="30" y="44" width="12" height="20" rx="5" fill="#FFB59D" stroke={INK} strokeWidth="2.5" />
          <rect x="98" y="44" width="12" height="20" rx="5" fill="#FFB59D" stroke={INK} strokeWidth="2.5" />
        </g>
      )}
      {mood === "helping" && (
        <g transform="translate(118 50) rotate(35)">
          <rect x="-4" y="0" width="8" height="34" rx="2" fill="#FFD66B" stroke={INK} strokeWidth="2" />
          <path d="M-4 34 L0 42 L4 34 Z" fill="#FFB59D" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="-4" y="-4" width="8" height="6" rx="1.5" fill="#F5A9D0" stroke={INK} strokeWidth="1.8" />
        </g>
      )}
      {/* tiny leaf on head */}
      <path d="M70 26 q6 -10 14 -10 q-4 8 -14 10z" fill="#80D4B2" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/** Alias used across the product: the mascot is one character in every screen. */
export const Mascot = Owl;

/* ------------------------------------------------------------------ Islands */

export type IslandKind = "story" | "shapes" | "numbers" | "sounds" | "discovery" | "creativity";

export const ISLAND_COLORS: Record<IslandKind, { top: string; accent: string; soft: string }> = {
  story: { top: "#FFD66B", accent: "#8F6200", soft: "#FFF5D6" },
  shapes: { top: "#B9AAED", accent: "#49338C", soft: "#F3EDFF" },
  numbers: { top: "#80D4B2", accent: "#16794D", soft: "#E5F7EF" },
  sounds: { top: "#FFB59D", accent: "#B04A26", soft: "#FFF0E8" },
  discovery: { top: "#F5A9D0", accent: "#7C2C57", soft: "#FDEBF5" },
  creativity: { top: "#FF9860", accent: "#8A3C12", soft: "#FFEADC" },
};

export function Island({ kind, size = 120, done, locked, className }: { kind: IslandKind; size?: number; done?: boolean; locked?: boolean; className?: string }) {
  const c = ISLAND_COLORS[kind];
  return (
    <svg width={size} height={size * 0.85} viewBox="0 0 140 120" className={className} aria-hidden="true" style={locked ? { filter: "grayscale(0.55)", opacity: 0.75 } : undefined}>
      {/* water ripples */}
      <ellipse cx="70" cy="100" rx="62" ry="14" fill="#CBE7FB" />
      <path d="M20 104 q8 -4 16 0 M104 104 q8 -4 16 0" stroke="#7EC8F5" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {/* sand */}
      <ellipse cx="70" cy="92" rx="52" ry="14" fill="#FBE3A8" stroke={INK} strokeWidth="2.5" />
      {/* hill */}
      <path d="M24 90 C30 56 52 44 70 44 C90 44 110 58 116 90 Z" fill={c.top} stroke={INK} strokeWidth="2.5" />
      {/* element */}
      {kind === "story" && (
        <g transform="translate(46 52)">
          <path d="M2 6 q12 -6 22 0 v26 q-10 -6 -22 0z" fill="#FFFFFF" stroke={INK} strokeWidth="2.2" />
          <path d="M24 6 q12 -6 22 0 v26 q-10 -6 -22 0z" fill="#FFFFFF" stroke={INK} strokeWidth="2.2" />
          <path d="M7 13 h12 M7 19 h10 M29 13 h12 M29 19 h9" stroke={c.accent} strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {kind === "shapes" && (
        <g>
          <path d="M44 80 L56 58 L68 80 Z" fill="#FFD66B" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="72" y="62" width="18" height="18" rx="2" fill="#FFFFFF" stroke={INK} strokeWidth="2.2" />
          <circle cx="96" cy="74" r="7" fill="#FFB59D" stroke={INK} strokeWidth="2.2" />
        </g>
      )}
      {kind === "numbers" && (
        <g>
          <rect x="66" y="46" width="4" height="36" fill="#8A5A2B" stroke={INK} strokeWidth="1.5" />
          <rect x="46" y="48" width="44" height="20" rx="5" fill="#FFFFFF" stroke={INK} strokeWidth="2.2" />
          <text x="68" y="63" textAnchor="middle" fontSize="14" fontWeight="800" fill={c.accent} fontFamily="sans-serif">1 2 3</text>
          <circle cx="44" cy="80" r="5" fill="#F0855F" stroke={INK} strokeWidth="1.8" />
          <circle cx="96" cy="80" r="5" fill="#F0855F" stroke={INK} strokeWidth="1.8" />
        </g>
      )}
      {kind === "sounds" && (
        <g>
          <path d="M58 58 v22 a6 6 0 1 1 -4 -5.6 V54 l20 -5 v22 a6 6 0 1 1 -4 -5.6 V58z" fill={c.accent} stroke={INK} strokeWidth="1.5" />
          <path d="M84 58 q6 6 0 14 M90 54 q10 10 0 22" stroke={c.accent} strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </g>
      )}
      {kind === "discovery" && (
        <g>
          <circle cx="70" cy="66" r="14" fill="#FFFFFF" stroke={INK} strokeWidth="2.2" />
          <path d="M70 56 L74 66 L70 76 L66 66 Z" fill="#F0855F" stroke={INK} strokeWidth="1.5" />
          <circle cx="70" cy="66" r="2" fill={INK} />
        </g>
      )}
      {kind === "creativity" && (
        <g>
          <path d="M52 76 c-8 -18 14 -30 28 -22 c10 6 6 14 0 14 c-6 0 -6 8 0 10 c-6 8 -22 8 -28 -2z" fill="#FFFFFF" stroke={INK} strokeWidth="2.2" />
          <circle cx="60" cy="62" r="3.5" fill="#6941C6" />
          <circle cx="70" cy="58" r="3.5" fill="#80D4B2" />
          <circle cx="78" cy="64" r="3.5" fill="#FFD66B" />
        </g>
      )}
      {/* palm */}
      <path d="M104 86 q2 -14 -2 -26" stroke="#8A5A2B" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M102 60 q-12 -4 -16 4 M102 60 q12 -6 16 2 M102 60 q-2 -10 6 -14" stroke="#16794D" strokeWidth="4" fill="none" strokeLinecap="round" />
      {done && (
        <g>
          <path d="M70 14 l6 12 13 2 -9.5 9 2.3 13 -11.8 -6.2 -11.8 6.2 2.3 -13 -9.5 -9 13 -2z" fill="#FFD66B" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      )}
      {locked && <circle cx="70" cy="30" r="0" />}
    </svg>
  );
}

/* ------------------------------------------------------------------ Scene illustrations */

export type IllustrationName =
  | "empty"
  | "family"
  | "teacher"
  | "classroom"
  | "books"
  | "progress"
  | "print"
  | "privacy"
  | "messages"
  | "upload"
  | "celebrate"
  | "search"
  | "connect"
  | "error"
  | "notebook"
  | "waiting"
  | "bookshelf"
  | "envelope"
  | "done";

export function Star({ x, y, s = 1, fill = "#FFD66B" }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 -8 l2.4 5 5.6 .8 -4 3.9 1 5.5 -5 -2.6 -5 2.6 1 -5.5 -4 -3.9 5.6 -.8z"
      fill={fill}
      stroke={INK}
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  );
}

export function Kid({ x, y, skin, hair, shirt, scale = 1, hijab }: { x: number; y: number; skin: string; hair: string; shirt: string; scale?: number; hijab?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-18 62 q0 -26 18 -26 q18 0 18 26z" fill={shirt} stroke={INK} strokeWidth="2.2" />
      {hijab ? (
        <path d="M-17 14 q0 -20 17 -20 q17 0 17 20 q0 16 -5 22 h-24 q-5 -6 -5 -22z" fill={hair} stroke={INK} strokeWidth="2.2" />
      ) : null}
      <circle cx="0" cy="14" r="14" fill={skin} stroke={INK} strokeWidth="2.2" />
      {!hijab && <path d="M-14 10 q2 -16 14 -16 q13 0 14 14 q-8 -8 -16 -6 q-6 2 -12 8z" fill={hair} stroke={INK} strokeWidth="2" />}
      <circle cx="-5" cy="15" r="1.8" fill={INK} />
      <circle cx="5" cy="15" r="1.8" fill={INK} />
      <path d="M-4 21 q4 3 8 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
  );
}

export function Illustration({ name, className, title }: { name: IllustrationName; className?: string; title?: string }) {
  const common = {
    className,
    role: title ? ("img" as const) : undefined,
    "aria-hidden": title ? undefined : true,
    "aria-label": title,
  };
  switch (name) {
    case "family":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="86" r="66" fill="#FFF0E8" />
          <path d="M40 120 h120" stroke="#FFD9C8" strokeWidth="10" strokeLinecap="round" />
          <Kid x={70} y={46} skin="#E2B48C" hair="#5B3A29" shirt="#6941C6" scale={1.3} hijab />
          <Kid x={128} y={70} skin="#C68B5E" hair="#2E2020" shirt="#80D4B2" scale={0.95} />
          <path d="M100 30 c-4 -6 -12 -3 -10 3 c1 4 10 10 10 10 s9 -6 10 -10 c2 -6 -6 -9 -10 -3z" fill="#FFB59D" stroke={INK} strokeWidth="2" />
          <Star x={160} y={34} />
        </svg>
      );
    case "teacher":
    case "classroom":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <rect x="24" y="22" width="152" height="86" rx="12" fill="#1F5B44" stroke={INK} strokeWidth="3" />
          <rect x="30" y="28" width="140" height="74" rx="8" fill="#2F7A5C" />
          <text x="62" y="62" fontSize="20" fontWeight="800" fill="#FFFFFF" fontFamily="sans-serif">3/4</text>
          <path d="M108 52 h40 M108 64 h30 M108 76 h36" stroke="#C3ECD9" strokeWidth="4" strokeLinecap="round" />
          <path d="M52 76 h40" stroke="#FFD66B" strokeWidth="4" strokeLinecap="round" />
          <rect x="18" y="108" width="164" height="8" rx="4" fill="#C98A00" />
          <Kid x={160} y={96} skin="#D9A57B" hair="#3B2F2F" shirt="#7EC8F5" scale={0.8} />
          <Star x={40} y={16} s={1.1} />
        </svg>
      );
    case "books":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <ellipse cx="100" cy="136" rx="80" ry="10" fill="#EEE7FF" />
          <rect x="38" y="46" width="30" height="88" rx="4" fill="#6941C6" stroke={INK} strokeWidth="2.5" />
          <rect x="70" y="30" width="34" height="104" rx="4" fill="#80D4B2" stroke={INK} strokeWidth="2.5" />
          <rect x="106" y="54" width="28" height="80" rx="4" fill="#FFB59D" stroke={INK} strokeWidth="2.5" />
          <rect x="136" y="38" width="30" height="96" rx="4" fill="#7EC8F5" stroke={INK} strokeWidth="2.5" transform="rotate(8 151 86)" />
          <path d="M44 62 h18 M76 48 h22 M112 70 h16" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <Star x={60} y={22} />
          <Star x={160} y={20} s={0.8} fill="#80D4B2" />
        </svg>
      );
    case "progress":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="84" r="64" fill="#E5F7EF" />
          <path d="M30 128 C60 120 70 90 96 88 C122 86 128 56 170 40" stroke="#16794D" strokeWidth="5" fill="none" strokeDasharray="2 10" strokeLinecap="round" />
          <circle cx="40" cy="124" r="9" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
          <circle cx="96" cy="88" r="9" fill="#80D4B2" stroke={INK} strokeWidth="2.5" />
          <Star x={168} y={38} s={1.6} />
          <path d="M150 64 l12 -8" stroke={INK} strokeWidth="2" />
        </svg>
      );
    case "print":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="82" r="62" fill="#EAF5FF" />
          <rect x="52" y="64" width="96" height="46" rx="10" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
          <rect x="66" y="30" width="68" height="40" rx="4" fill="#FFFDF7" stroke={INK} strokeWidth="2.5" />
          <rect x="64" y="96" width="72" height="44" rx="3" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
          <path d="M74 108 h40 M74 118 h52 M74 128 h30" stroke="#6941C6" strokeWidth="3" strokeLinecap="round" />
          <circle cx="132" cy="80" r="4" fill="#80D4B2" />
          <Star x={152} y={36} />
        </svg>
      );
    case "privacy":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="82" r="62" fill="#EEE7FF" />
          <path d="M100 26 l46 16 v32 c0 30 -20 50 -46 60 c-26 -10 -46 -30 -46 -60 v-32z" fill="#FFFFFF" stroke={INK} strokeWidth="3" />
          <path d="M100 38 l34 12 v24 c0 22 -15 37 -34 45z" fill="#C3ACF7" />
          <path d="M82 80 l12 12 24 -26" stroke="#16794D" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "messages":
    case "connect":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="82" r="62" fill="#E5F7EF" />
          <path d="M34 44 h80 a12 12 0 0 1 12 12 v30 a12 12 0 0 1 -12 12 h-50 l-16 14 v-14 h-14 a12 12 0 0 1 -12 -12 v-30 a12 12 0 0 1 12 -12z" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
          <path d="M46 62 h56 M46 76 h40" stroke="#6941C6" strokeWidth="4" strokeLinecap="round" />
          <path d="M166 80 h-60 a10 10 0 0 0 -10 10 v24 a10 10 0 0 0 10 10 h38 l14 12 v-12 h8 a10 10 0 0 0 10 -10 v-24 a10 10 0 0 0 -10 -10z" fill="#80D4B2" stroke={INK} strokeWidth="2.5" />
          <path d="M114 98 h40 M114 110 h26" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case "upload":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="84" r="60" fill="#EEE7FF" />
          <rect x="62" y="34" width="76" height="98" rx="8" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
          <path d="M74 54 h52 M74 66 h40 M74 78 h48" stroke="#C3ACF7" strokeWidth="4" strokeLinecap="round" />
          <circle cx="138" cy="112" r="22" fill="#6941C6" stroke={INK} strokeWidth="2.5" />
          <path d="M138 122 v-20 M130 110 l8 -8 8 8" stroke="#FFFFFF" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "celebrate":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="84" r="62" fill="#FFF4D1" />
          <Star x={60} y={50} s={2} />
          <Star x={140} y={44} s={1.4} fill="#80D4B2" />
          <Star x={110} y={110} s={1.7} fill="#FFB59D" />
          <circle cx="44" cy="110" r="5" fill="#7EC8F5" />
          <circle cx="160" cy="100" r="5" fill="#C3ACF7" />
        </svg>
      );
    case "search":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="82" r="62" fill="#EAF5FF" />
          <circle cx="90" cy="74" r="30" fill="#FFFFFF" stroke={INK} strokeWidth="4" />
          <path d="M112 96 l28 28" stroke={INK} strokeWidth="8" strokeLinecap="round" />
          <path d="M78 66 q8 -10 20 -4" stroke="#7EC8F5" strokeWidth="4" fill="none" strokeLinecap="round" />
        </svg>
      );
    case "error":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="82" r="62" fill="#FFF0E8" />
          <path d="M100 38 l46 80 h-92z" fill="#FFFFFF" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M100 66 v26" stroke="#B04A26" strokeWidth="7" strokeLinecap="round" />
          <circle cx="100" cy="104" r="4.5" fill="#B04A26" />
        </svg>
      );
    case "notebook":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <ellipse cx="100" cy="140" rx="78" ry="10" fill="#E5F7EF" />
          <circle cx="100" cy="80" r="64" fill="#FFF5D6" />
          <g transform="translate(96 66) rotate(-6)">
            <rect x="0" y="0" width="74" height="58" rx="6" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
            <line x1="37" y1="2" x2="37" y2="56" stroke={INK} strokeWidth="2" />
            <path d="M8 14 h22 M8 24 h18 M44 14 h22 M44 24 h16" stroke="#B9AAED" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 6" />
          </g>
          <g transform="translate(10 30)">
            <Owl mood="curious" size={104} />
          </g>
          <Star x={172} y={30} />
          <Star x={30} y={24} s={0.7} fill="#F5A9D0" />
        </svg>
      );
    case "waiting":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="84" r="64" fill="#F3EDFF" />
          <path d="M60 64 C80 30 120 30 140 64" stroke="#6941C6" strokeWidth="3" fill="none" strokeDasharray="3 8" strokeLinecap="round" />
          <rect x="82" y="30" width="36" height="22" rx="8" fill="#FFFFFF" stroke={INK} strokeWidth="2.2" />
          <text x="100" y="46" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6941C6" fontFamily="sans-serif">···</text>
          <Kid x={56} y={70} skin="#E2B48C" hair="#5B3A29" shirt="#80D4B2" scale={1.05} hijab />
          <Kid x={146} y={70} skin="#C68B5E" hair="#2E2020" shirt="#7EC8F5" scale={1.05} />
          <Star x={100} y={120} s={1.2} />
        </svg>
      );
    case "bookshelf":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="82" r="64" fill="#EAF5FF" />
          <rect x="30" y="98" width="140" height="8" rx="3" fill="#C98A00" stroke={INK} strokeWidth="2" />
          <rect x="30" y="56" width="140" height="8" rx="3" fill="#C98A00" stroke={INK} strokeWidth="2" />
          <rect x="40" y="70" width="14" height="28" rx="2" fill="#B9AAED" stroke={INK} strokeWidth="2" />
          <rect x="56" y="74" width="12" height="24" rx="2" fill="#FFD66B" stroke={INK} strokeWidth="2" />
          <rect x="128" y="28" width="12" height="28" rx="2" fill="#80D4B2" stroke={INK} strokeWidth="2" />
          <rect x="142" y="32" width="14" height="24" rx="2" fill="#F5A9D0" stroke={INK} strokeWidth="2" transform="rotate(10 149 44)" />
          <g transform="translate(78 54)">
            <Owl mood="curious" size={72} />
          </g>
          <Star x={46} y={34} />
        </svg>
      );
    case "envelope":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="82" r="64" fill="#FDEBF5" />
          <rect x="46" y="50" width="108" height="72" rx="10" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
          <path d="M48 54 L100 92 L152 54" stroke={INK} strokeWidth="2.5" fill="#F3EDFF" strokeLinejoin="round" />
          <path d="M100 30 c-5 -8 -16 -4 -13 4 c1 5 13 13 13 13 s12 -8 13 -13 c3 -8 -8 -12 -13 -4z" fill="#F5A9D0" stroke={INK} strokeWidth="2" />
          <Star x={162} y={44} s={0.9} />
          <Star x={38} y={110} s={0.7} fill="#80D4B2" />
        </svg>
      );
    case "done":
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="82" r="64" fill="#E5F7EF" />
          <g transform="translate(112 74) rotate(6)">
            <rect x="0" y="0" width="58" height="50" rx="6" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
            <path d="M14 26 l10 10 20 -22" stroke="#16794D" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g transform="translate(14 26)">
            <Owl mood="celebrating" size={108} />
          </g>
          <Star x={176} y={40} s={1.3} />
        </svg>
      );
    case "empty":
    default:
      return (
        <svg viewBox="0 0 200 160" {...common}>
          <circle cx="100" cy="84" r="62" fill="#EEE7FF" />
          <g transform="translate(40 18) scale(0.85)">
            <Owl mood="resting" size={140} />
          </g>
          <Star x={160} y={38} s={0.9} />
        </svg>
      );
  }
}

/** Floating decorative educational shapes (hidden in calm mode). */
export function FloatingShapes() {
  return (
    <div className="decor pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <svg className="absolute top-[12%] start-[6%] w-10 h-10 animate-float" viewBox="0 0 40 40">
        <path d="M20 4 l5 10 11 1.6 -8 7.8 2 11 -10 -5.2 -10 5.2 2 -11 -8 -7.8 11 -1.6z" fill="#FFD66B" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <svg className="absolute top-[22%] end-[8%] w-12 h-12 animate-float-slow" viewBox="0 0 48 48">
        <rect x="8" y="8" width="32" height="32" rx="6" fill="#80D4B2" stroke={INK} strokeWidth="2" transform="rotate(12 24 24)" />
        <text x="24" y="30" textAnchor="middle" fontSize="16" fontWeight="800" fill={INK} fontFamily="sans-serif">7</text>
      </svg>
      <svg className="absolute bottom-[18%] start-[10%] w-12 h-12 animate-float-slow" viewBox="0 0 48 48">
        <circle cx="24" cy="24" r="16" fill="#7EC8F5" stroke={INK} strokeWidth="2" />
        <path d="M24 8 v32 M8 24 h32" stroke={INK} strokeWidth="2" />
        <path d="M24 8 a16 16 0 0 1 16 16 h-16z" fill="#6941C6" />
      </svg>
      <svg className="absolute bottom-[12%] end-[14%] w-14 h-14 animate-float" viewBox="0 0 56 56">
        <rect x="6" y="22" width="40" height="10" rx="3" fill="#FFB59D" stroke={INK} strokeWidth="2" transform="rotate(-30 28 28)" />
        <path d="M43 13 l7 -4 -2 8z" fill={INK} transform="rotate(0)" />
      </svg>
      <svg className="absolute top-[90%] start-[47%] w-8 h-8 animate-float-slow" viewBox="0 0 32 32">
        <path d="M16 3 l12 22 h-24z" fill="#C3ACF7" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
