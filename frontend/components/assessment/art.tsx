/**
 * Original SVG art for « Le monde des découvertes » (no external images).
 * - WorldScene: full-screen illustrated environment per world (Calm Mode = flat soft colour).
 * - WorldEmblem: small island illustration used on the adventure map.
 * - Glyph / ShapeGlyph: exact, deterministic objects and shapes used by the games
 *   (quantities and geometry are never generated images).
 */
import React from "react";

const INK = "#243047";

export type WorldId = "attention" | "memory" | "shapes" | "village" | "workshop" | "treasure";

export const WORLD_THEME: Record<WorldId, { sky: string; ground: string; accent: string; soft: string; card: string }> = {
  attention: { sky: "linear-gradient(180deg,#E3F6EE 0%,#F4FBF7 55%,#FFFDF7 100%)", ground: "#BDE49D", accent: "#80D4B2", soft: "#E9F8F1", card: "#F4FBF8" },
  memory: { sky: "linear-gradient(180deg,#DDF0FC 0%,#F1EBFF 55%,#FFFDF7 100%)", ground: "#C9B8F5", accent: "#7EC8F5", soft: "#EEF7FD", card: "#F6F3FF" },
  shapes: { sky: "linear-gradient(180deg,#F1EBFF 0%,#FDEBF5 55%,#FFF4EE 100%)", ground: "#F5A9D0", accent: "#B59CF0", soft: "#F7F2FF", card: "#FDF6FA" },
  village: { sky: "linear-gradient(180deg,#FFF0E6 0%,#FFF7EC 55%,#FFFDF7 100%)", ground: "#FFB59D", accent: "#FF9860", soft: "#FFF5EE", card: "#FFF8F2" },
  workshop: { sky: "linear-gradient(180deg,#FDEBF5 0%,#F3EEFF 55%,#EFFAF5 100%)", ground: "#80D4B2", accent: "#F5A9D0", soft: "#FDF2F8", card: "#FEF7FB" },
  treasure: { sky: "linear-gradient(180deg,#EEE7FF 0%,#E4F3FD 55%,#FFF8E1 100%)", ground: "#FFD66B", accent: "#6941C6", soft: "#F4F0FF", card: "#FAF8FF" },
};

function Tree({ x, y, s = 1, c = "#80D4B2" }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-5" y="0" width="10" height="34" rx="3" fill="#B07A4A" stroke={INK} strokeWidth="2.5" />
      <circle cx="0" cy="-12" r="26" fill={c} stroke={INK} strokeWidth="2.5" />
      <circle cx="-14" cy="2" r="16" fill={c} stroke={INK} strokeWidth="2.5" />
      <circle cx="15" cy="2" r="16" fill={c} stroke={INK} strokeWidth="2.5" />
    </g>
  );
}
function StarShape({ x, y, r = 10, fill = "#FFD66B" }: { x: number; y: number; r?: number; fill?: string }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r * 0.45 : r;
    return `${(x + rad * Math.cos(a)).toFixed(1)},${(y + rad * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return <polygon points={pts} fill={fill} stroke={INK} strokeWidth="2" strokeLinejoin="round" />;
}
function Cloudy({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity="0.95">
      <path d="M0 30 q0 -22 24 -22 q10 -18 32 -8 q22 -6 26 16 q18 2 16 14 z" fill="#fff" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
    </g>
  );
}
function House({ x, y, s = 1, wall = "#FFE2D7", roof = "#FF9860" }: { x: number; y: number; s?: number; wall?: string; roof?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-26" y="-8" width="52" height="40" rx="4" fill={wall} stroke={INK} strokeWidth="2.5" />
      <path d="M-34 -6 L0 -36 L34 -6 Z" fill={roof} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="-7" y="10" width="14" height="22" rx="3" fill="#FFD66B" stroke={INK} strokeWidth="2" />
      <rect x="-20" y="2" width="10" height="10" rx="2" fill="#DDF0FC" stroke={INK} strokeWidth="2" />
    </g>
  );
}
function Butterfly({ x, y, c = "#FFD66B" }: { x: number; y: number; c?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="-8" cy="-4" rx="9" ry="7" fill={c} stroke={INK} strokeWidth="2" />
      <ellipse cx="8" cy="-4" rx="9" ry="7" fill={c} stroke={INK} strokeWidth="2" />
      <ellipse cx="-6" cy="6" rx="6" ry="5" fill={c} stroke={INK} strokeWidth="2" />
      <ellipse cx="6" cy="6" rx="6" ry="5" fill={c} stroke={INK} strokeWidth="2" />
      <rect x="-1.5" y="-10" width="3" height="20" rx="1.5" fill={INK} />
    </g>
  );
}

function SceneDecor({ world }: { world: WorldId }) {
  switch (world) {
    case "attention":
      return (
        <>
          <Tree x={90} y={520} s={1.4} />
          <Tree x={210} y={560} s={1.1} c="#BDE49D" />
          <Tree x={1330} y={520} s={1.5} c="#BDE49D" />
          <Tree x={1200} y={570} s={1} />
          <Butterfly x={300} y={180} />
          <Butterfly x={1150} y={140} c="#F5A9D0" />
          <Butterfly x={1260} y={300} c="#7EC8F5" />
          <path d="M60 220 q20 -24 40 0 q-20 10 -40 0z" fill="#80D4B2" stroke={INK} strokeWidth="2" />
          <path d="M1380 120 q20 -24 40 0 q-20 10 -40 0z" fill="#BDE49D" stroke={INK} strokeWidth="2" />
        </>
      );
    case "memory":
      return (
        <>
          <Cloudy x={60} y={110} s={1.4} />
          <Cloudy x={1180} y={70} s={1.2} />
          <Cloudy x={980} y={210} s={0.9} />
          <StarShape x={340} y={120} r={14} />
          <StarShape x={1100} y={330} r={10} fill="#B59CF0" />
          <StarShape x={210} y={320} r={9} fill="#7EC8F5" />
          {[110, 180, 1260, 1330].map((x, i) => (
            <g key={x} transform={`translate(${x} ${560 - (i % 2) * 20})`}>
              <rect x="-2" y="0" width="4" height="40" fill="#5FC39A" />
              <circle cx="0" cy="0" r="14" fill={i % 2 ? "#F5A9D0" : "#B59CF0"} stroke={INK} strokeWidth="2.5" />
              <circle cx="0" cy="0" r="5" fill="#FFD66B" />
            </g>
          ))}
        </>
      );
    case "shapes":
      return (
        <>
          <path d="M60 560 L140 440 L220 560 Z" fill="#B59CF0" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <rect x="1210" y="460" width="110" height="110" rx="14" fill="#F5A9D0" stroke={INK} strokeWidth="3" transform="rotate(8 1265 515)" />
          <circle cx="1340" cy="200" r="40" fill="#FFB59D" stroke={INK} strokeWidth="3" />
          <path d="M240 160 l30 -18 30 18 v34 l-30 18 -30 -18z" fill="#EEE7FF" stroke={INK} strokeWidth="3" />
          <StarShape x={1100} y={120} r={16} fill="#FFD66B" />
        </>
      );
    case "village":
      return (
        <>
          <House x={110} y={520} s={1.3} />
          <House x={1320} y={520} s={1.2} wall="#FFF1C7" roof="#FFB59D" />
          <House x={1190} y={560} s={0.85} wall="#E3F6EE" roof="#FF9860" />
          <g transform="translate(260 545)">
            <rect x="-30" y="-6" width="60" height="34" rx="6" fill="#FFD66B" stroke={INK} strokeWidth="2.5" />
            <path d="M-30 -6 q30 -26 60 0" fill="#FF9860" stroke={INK} strokeWidth="2.5" />
            <rect x="-6" y="2" width="12" height="10" rx="2" fill="#fff" stroke={INK} strokeWidth="2" />
          </g>
          <path d="M0 610 C300 560 520 640 760 600 S1200 560 1440 610" stroke="#FFF7EC" strokeWidth="26" fill="none" strokeLinecap="round" />
        </>
      );
    case "workshop":
      return (
        <>
          <g transform="translate(110 470) rotate(-20)">
            <rect x="-10" y="-70" width="20" height="120" rx="4" fill="#FFD66B" stroke={INK} strokeWidth="2.5" />
            <path d="M-10 50 L0 74 L10 50 Z" fill="#FFE2D7" stroke={INK} strokeWidth="2.5" />
          </g>
          <g transform="translate(1310 460) rotate(18)">
            <rect x="-7" y="-60" width="14" height="90" rx="4" fill="#B59CF0" stroke={INK} strokeWidth="2.5" />
            <path d="M-12 30 q12 40 24 0 z" fill="#F5A9D0" stroke={INK} strokeWidth="2.5" />
          </g>
          <rect x="1150" y="130" width="120" height="90" rx="8" fill="#fff" stroke={INK} strokeWidth="2.5" transform="rotate(-6 1210 175)" />
          <path d="M1170 190 q30 -40 60 -6 q20 20 30 -4" stroke="#80D4B2" strokeWidth="5" fill="none" strokeLinecap="round" transform="rotate(-6 1210 175)" />
          <circle cx="260" cy="160" r="12" fill="#F5A9D0" stroke={INK} strokeWidth="2" />
          <circle cx="300" cy="190" r="9" fill="#80D4B2" stroke={INK} strokeWidth="2" />
          <circle cx="240" cy="210" r="8" fill="#FFD66B" stroke={INK} strokeWidth="2" />
        </>
      );
    case "treasure":
      return (
        <>
          <g transform="translate(130 520)">
            <rect x="-55" y="-20" width="110" height="60" rx="8" fill="#FFD66B" stroke={INK} strokeWidth="3" />
            <path d="M-55 -20 q55 -50 110 0" fill="#B07A4A" stroke={INK} strokeWidth="3" />
            <rect x="-10" y="-8" width="20" height="22" rx="4" fill="#6941C6" stroke={INK} strokeWidth="2.5" />
          </g>
          {[[1250, 540, "#7EC8F5"], [1310, 510, "#B59CF0"], [1370, 545, "#80D4B2"]].map(([x, y, c]) => (
            <rect key={String(x)} x={Number(x) - 22} y={Number(y) - 30} width="44" height="62" rx="5" fill={String(c)} stroke={INK} strokeWidth="2.5" />
          ))}
          <StarShape x={320} y={140} r={16} />
          <StarShape x={1150} y={110} r={12} fill="#7EC8F5" />
          <StarShape x={1050} y={240} r={8} fill="#B59CF0" />
        </>
      );
  }
}

/** Illustrated world environment. The task itself sits in a calm card above it (never busy art behind instructions). */
export function WorldScene({ world, calm }: { world: WorldId | "map"; calm?: boolean }) {
  if (calm) {
    return <div className="fixed inset-0 -z-10" style={{ background: world === "map" ? "#F7F5FC" : WORLD_THEME[world].soft }} aria-hidden="true" />;
  }
  if (world === "map") {
    return <div className="fixed inset-0 -z-10" style={{ background: "linear-gradient(180deg,#DDF0FC 0%,#EEE7FF 50%,#FFFDF7 100%)" }} aria-hidden="true" />;
  }
  const th = WORLD_THEME[world];
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" style={{ background: th.sky }} aria-hidden="true">
      <svg viewBox="0 0 1440 700" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
        <path d="M0 520 C200 470 360 560 620 520 S1100 470 1440 520 V700 H0Z" fill={th.ground} opacity="0.55" />
        <path d="M0 590 C260 550 520 620 760 590 S1180 560 1440 600 V700 H0Z" fill={th.ground} stroke={INK} strokeWidth="3" />
        {/* decor pulled toward the centre so it stays visible when the scene is cropped on narrower screens */}
        <g className="decor" transform="translate(720 600) scale(0.78) translate(-720 -600)">
          <SceneDecor world={world} />
        </g>
      </svg>
    </div>
  );
}

export function WorldEmblem({ world, size = 120, done, active }: { world: WorldId; size?: number; done?: boolean; active?: boolean }) {
  const th = WORLD_THEME[world];
  const inner: Record<WorldId, React.ReactNode> = {
    attention: (<><Tree x={48} y={40} s={0.55} /><Butterfly x={82} y={30} /></>),
    memory: (<><Cloudy x={30} y={14} s={0.55} /><StarShape x={80} y={38} r={9} /><circle cx="44" cy="54" r="7" fill="#B59CF0" stroke={INK} strokeWidth="2" /></>),
    shapes: (<><path d="M30 62 L46 34 L62 62Z" fill="#B59CF0" stroke={INK} strokeWidth="2.5" /><rect x="64" y="40" width="24" height="24" rx="4" fill="#F5A9D0" stroke={INK} strokeWidth="2.5" /></>),
    village: (<House x={60} y={50} s={0.55} />),
    workshop: (<><g transform="translate(46 46) rotate(-25)"><rect x="-5" y="-26" width="10" height="44" rx="2" fill="#FFD66B" stroke={INK} strokeWidth="2" /><path d="M-5 18 L0 28 L5 18Z" fill="#FFE2D7" stroke={INK} strokeWidth="2" /></g><circle cx="78" cy="40" r="9" fill="#80D4B2" stroke={INK} strokeWidth="2" /></>),
    treasure: (<><rect x="38" y="40" width="44" height="26" rx="4" fill="#FFD66B" stroke={INK} strokeWidth="2.5" /><path d="M38 40 q22 -20 44 0" fill="#B07A4A" stroke={INK} strokeWidth="2.5" /><StarShape x={60} y={22} r={8} /></>),
  };
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 120 96" aria-hidden="true" className={active ? "motion-safe:animate-float" : undefined}>
      <ellipse cx="60" cy="80" rx="54" ry="13" fill="#000" opacity="0.06" />
      <path d="M8 70 C10 40 40 36 60 36 S112 40 112 70 C100 86 20 86 8 70Z" fill={th.ground} stroke={INK} strokeWidth="3" />
      <path d="M14 66 C30 56 90 56 106 66" stroke="#fff" strokeOpacity="0.6" strokeWidth="4" fill="none" strokeLinecap="round" />
      {inner[world]}
      {done && (
        <g transform="translate(96 18)">
          <circle r="14" fill="#80D4B2" stroke={INK} strokeWidth="2.5" />
          <path d="M-6 0 l4 5 l8 -9" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ objects */

export const COLOR_HEX: Record<string, string> = { yellow: "#FFD66B", blue: "#7EC8F5", red: "#F47C6B", green: "#80D4B2", purple: "#B59CF0" };

function Mark({ mark }: { mark?: string }) {
  if (!mark) return null;
  if (mark === "star") return <StarShape x={38} y={10} r={7} fill="#fff" />;
  if (mark === "dot") return <circle cx="38" cy="10" r="5.5" fill="#fff" stroke={INK} strokeWidth="2" />;
  return <rect x="31" y="6" width="14" height="6" rx="3" fill="#fff" stroke={INK} strokeWidth="2" />;
}

export function Glyph({ kind, color, mark, size = 56, title }: { kind: string; color?: string; mark?: string; size?: number; title?: string }) {
  const c = color ? COLOR_HEX[color] || color : undefined;
  const body = (() => {
    switch (kind) {
      case "butterfly":
        return <Butterfly x={24} y={26} c={c || "#FFD66B"} />;
      case "fish":
        return (<g><path d="M8 24 q14 -14 28 0 q-14 14 -28 0z" fill={c || "#7EC8F5"} stroke={INK} strokeWidth="2.2" /><path d="M36 24 l8 -7 v14z" fill={c || "#7EC8F5"} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><circle cx="15" cy="22" r="2" fill={INK} /></g>);
      case "bird":
        return (<g><circle cx="24" cy="26" r="13" fill={c || "#F5A9D0"} stroke={INK} strokeWidth="2.2" /><path d="M36 24 l7 2 -7 3z" fill="#FFD66B" stroke={INK} strokeWidth="1.8" /><circle cx="29" cy="22" r="2" fill={INK} /><path d="M14 28 q8 6 14 0" fill="none" stroke={INK} strokeWidth="2" /></g>);
      case "flower":
        return (<g>{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="24" cy="14" rx="6" ry="9" fill={c || "#F5A9D0"} stroke={INK} strokeWidth="2" transform={`rotate(${a} 24 24)`} />)}<circle cx="24" cy="24" r="6" fill="#FFD66B" stroke={INK} strokeWidth="2" /></g>);
      case "ball":
        return (<g><circle cx="24" cy="24" r="16" fill={c || "#F47C6B"} stroke={INK} strokeWidth="2.2" /><path d="M8 24 h32 M24 8 q10 16 0 32" fill="none" stroke="#fff" strokeWidth="3" /></g>);
      case "leaf":
        return (<g><path d="M10 38 C10 14 30 8 40 8 C40 26 30 40 10 38Z" fill={c || "#80D4B2"} stroke={INK} strokeWidth="2.2" /><path d="M12 36 L34 14" stroke={INK} strokeWidth="2" /></g>);
      case "star":
        return <StarShape x={24} y={25} r={17} fill={c || "#FFD66B"} />;
      case "apple":
        return (<g><circle cx="24" cy="27" r="14" fill={c || "#F47C6B"} stroke={INK} strokeWidth="2.2" /><path d="M24 13 q2 -6 7 -7" stroke={INK} strokeWidth="2.2" fill="none" strokeLinecap="round" /><path d="M26 11 q8 -4 10 2 q-6 3 -10 -2z" fill="#80D4B2" stroke={INK} strokeWidth="1.6" /></g>);
      case "moon":
        return <path d="M30 8 a16 16 0 1 0 10 28 a13 13 0 1 1 -10 -28z" fill={c || "#FFF1C7"} stroke={INK} strokeWidth="2.2" />;
      case "sun":
        return (<g><g stroke="#FFB020" strokeWidth="3" strokeLinecap="round">{Array.from({ length: 8 }).map((_, i) => <line key={i} x1="24" y1="4" x2="24" y2="9" transform={`rotate(${i * 45} 24 24)`} />)}</g><circle cx="24" cy="24" r="11" fill={c || "#FFD66B"} stroke={INK} strokeWidth="2.2" /></g>);
      case "heart":
        return <path d="M24 40 C4 26 8 10 18 10 c4 0 6 3 6 3 s2 -3 6 -3 c10 0 14 16 -6 30z" fill={c || "#F5A9D0"} stroke={INK} strokeWidth="2.2" />;
      case "cloud":
        return <path d="M8 32 q0 -12 12 -12 q4 -10 14 -6 q10 -2 12 10 q6 2 4 8z" fill={c || "#fff"} stroke={INK} strokeWidth="2.2" />;
      case "cat":
        return (<g><path d="M12 18 l2 -10 7 7 h6 l7 -7 2 10" fill={c || "#FFB59D"} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><circle cx="24" cy="26" r="13" fill={c || "#FFB59D"} stroke={INK} strokeWidth="2.2" /><circle cx="19" cy="24" r="2" fill={INK} /><circle cx="29" cy="24" r="2" fill={INK} /><path d="M21 30 q3 3 6 0" fill="none" stroke={INK} strokeWidth="2" /></g>);
      case "rabbit":
        return (<g><ellipse cx="18" cy="12" rx="4" ry="10" fill={c || "#fff"} stroke={INK} strokeWidth="2.2" /><ellipse cx="30" cy="12" rx="4" ry="10" fill={c || "#fff"} stroke={INK} strokeWidth="2.2" /><circle cx="24" cy="30" r="12" fill={c || "#fff"} stroke={INK} strokeWidth="2.2" /><circle cx="20" cy="28" r="2" fill={INK} /><circle cx="28" cy="28" r="2" fill={INK} /></g>);
      case "turtle":
        return (<g><ellipse cx="24" cy="28" rx="16" ry="11" fill={c || "#80D4B2"} stroke={INK} strokeWidth="2.2" /><circle cx="42" cy="26" r="5" fill="#BDE49D" stroke={INK} strokeWidth="2" /><path d="M14 26 l10 -6 10 6 -10 6z" fill="none" stroke={INK} strokeWidth="1.6" /></g>);
      case "math_book":
      case "reading_book":
        return (<g><rect x="9" y="8" width="30" height="34" rx="3" fill={kind === "math_book" ? "#7EC8F5" : "#FFB59D"} stroke={INK} strokeWidth="2.2" /><rect x="14" y="14" width="20" height="10" rx="2" fill="#fff" stroke={INK} strokeWidth="1.6" /><text x="24" y="22.5" fontSize="8" textAnchor="middle" fontWeight="800" fill={INK} direction="ltr">{kind === "math_book" ? "1+2" : "Aa"}</text></g>);
      case "notebook":
        return (<g><rect x="11" y="7" width="26" height="34" rx="3" fill="#FFF1C7" stroke={INK} strokeWidth="2.2" />{[16, 22, 28, 34].map((y) => <line key={y} x1="16" y1={y} x2="33" y2={y} stroke="#7EC8F5" strokeWidth="1.6" />)}<line x1="15" y1="7" x2="15" y2="41" stroke="#F47C6B" strokeWidth="1.6" /></g>);
      case "pencil":
        return (<g transform="rotate(-35 24 24)"><rect x="19" y="4" width="10" height="32" rx="2" fill="#FFD66B" stroke={INK} strokeWidth="2.2" /><path d="M19 36 L24 46 L29 36Z" fill="#FFE2D7" stroke={INK} strokeWidth="2" /><rect x="19" y="4" width="10" height="5" fill="#F5A9D0" stroke={INK} strokeWidth="2" /></g>);
      case "eraser":
        return (<g transform="rotate(-15 24 24)"><rect x="9" y="17" width="30" height="15" rx="4" fill="#F5A9D0" stroke={INK} strokeWidth="2.2" /><rect x="27" y="17" width="12" height="15" rx="3" fill="#7EC8F5" stroke={INK} strokeWidth="2.2" /></g>);
      case "ruler":
        return (<g transform="rotate(-20 24 24)"><rect x="4" y="18" width="40" height="12" rx="2" fill="#BDE49D" stroke={INK} strokeWidth="2.2" />{[10, 16, 22, 28, 34, 40].map((x) => <line key={x} x1={x} y1="18" x2={x} y2={x % 12 === 4 ? 25 : 22} stroke={INK} strokeWidth="1.6" />)}</g>);
      case "crayons":
        return (<g>{["#F47C6B", "#FFD66B", "#80D4B2", "#7EC8F5"].map((col, i) => <g key={col}><rect x={10 + i * 8} y="12" width="6" height="28" rx="2" fill={col} stroke={INK} strokeWidth="1.8" /><path d={`M${10 + i * 8} 12 L${13 + i * 8} 5 L${16 + i * 8} 12Z`} fill={col} stroke={INK} strokeWidth="1.6" /></g>)}</g>);
      case "toy_car":
        return (<g><path d="M6 30 v-8 l8 -8 h18 l8 8 h2 v8z" fill="#F47C6B" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><circle cx="14" cy="32" r="5" fill={INK} /><circle cx="34" cy="32" r="5" fill={INK} /><rect x="17" y="16" width="12" height="7" rx="1" fill="#DDF0FC" stroke={INK} strokeWidth="1.6" /></g>);
      case "tablet_toy":
        return (<g><rect x="6" y="14" width="36" height="22" rx="10" fill="#B59CF0" stroke={INK} strokeWidth="2.2" /><path d="M14 25 h6 M17 22 v6" stroke={INK} strokeWidth="2.2" /><circle cx="31" cy="23" r="2" fill={INK} /><circle cx="35" cy="27" r="2" fill={INK} /></g>);
      case "pillow":
        return <rect x="6" y="14" width="36" height="22" rx="9" fill="#EEE7FF" stroke={INK} strokeWidth="2.2" />;
      case "wake_up":
        return (<g><rect x="6" y="28" width="36" height="10" rx="3" fill="#B59CF0" stroke={INK} strokeWidth="2" /><circle cx="16" cy="22" r="6" fill="#FFE2D7" stroke={INK} strokeWidth="2" /><g transform="translate(34 12) scale(0.45)"><circle cx="24" cy="24" r="11" fill="#FFD66B" stroke={INK} strokeWidth="3" /></g></g>);
      case "brush_teeth":
        return (<g><rect x="8" y="20" width="26" height="6" rx="3" fill="#7EC8F5" stroke={INK} strokeWidth="2" /><rect x="30" y="14" width="10" height="8" rx="2" fill="#fff" stroke={INK} strokeWidth="2" /><circle cx="14" cy="36" r="4" fill="#DDF0FC" stroke={INK} strokeWidth="1.6" /><circle cx="22" cy="38" r="3" fill="#DDF0FC" stroke={INK} strokeWidth="1.6" /></g>);
      case "breakfast":
        return (<g><path d="M8 24 h32 q-2 16 -16 16 q-14 0 -16 -16z" fill="#FFE2D7" stroke={INK} strokeWidth="2.2" /><path d="M16 18 q2 -6 0 -10 M24 18 q2 -6 0 -10 M32 18 q2 -6 0 -10" stroke="#B59CF0" strokeWidth="2" fill="none" strokeLinecap="round" /></g>);
      case "pack_bag":
        return (<g><rect x="10" y="14" width="28" height="28" rx="6" fill="#80D4B2" stroke={INK} strokeWidth="2.2" /><path d="M18 14 v-4 h12 v4" fill="none" stroke={INK} strokeWidth="2.2" /><rect x="16" y="24" width="16" height="8" rx="2" fill="#fff" stroke={INK} strokeWidth="1.8" /></g>);
      case "go_school":
      case "school":
        return (<g><rect x="8" y="20" width="32" height="22" rx="2" fill="#FFF1C7" stroke={INK} strokeWidth="2.2" /><path d="M5 21 L24 8 L43 21Z" fill="#FF9860" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><rect x="20" y="30" width="8" height="12" fill="#7EC8F5" stroke={INK} strokeWidth="1.8" /><path d="M24 8 v-6 l6 2 -6 2" stroke={INK} strokeWidth="1.8" fill="#F47C6B" /></g>);
      case "tree":
        return (<g><rect x="21" y="28" width="6" height="14" fill="#B07A4A" stroke={INK} strokeWidth="2" /><circle cx="24" cy="20" r="14" fill="#80D4B2" stroke={INK} strokeWidth="2.2" /></g>);
      case "house":
        return (<g><rect x="10" y="22" width="28" height="20" rx="2" fill="#FFE2D7" stroke={INK} strokeWidth="2.2" /><path d="M6 23 L24 8 L42 23Z" fill="#F47C6B" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /><rect x="21" y="30" width="7" height="12" fill="#FFD66B" stroke={INK} strokeWidth="1.8" /></g>);
      case "bridge":
        return (<g><path d="M4 34 q20 -22 40 0" fill="none" stroke="#B07A4A" strokeWidth="6" /><path d="M4 36 h40" stroke={INK} strokeWidth="2.2" /><path d="M2 40 q6 -3 12 0 t12 0 t12 0 t10 0" stroke="#7EC8F5" strokeWidth="3" fill="none" /></g>);
      case "fountain":
        return (<g><path d="M8 34 h32 v6 h-32z" fill="#DDF0FC" stroke={INK} strokeWidth="2.2" /><path d="M24 34 v-16" stroke={INK} strokeWidth="2.2" /><path d="M24 18 q-10 2 -12 14 M24 18 q10 2 12 14" stroke="#7EC8F5" strokeWidth="3" fill="none" /></g>);
      case "garden":
        return (<g><path d="M4 40 h40" stroke="#5FC39A" strokeWidth="4" />{[12, 24, 36].map((x, i) => <g key={x}><line x1={x} y1="40" x2={x} y2="26" stroke="#5FC39A" strokeWidth="2.5" /><circle cx={x} cy="24" r="5" fill={["#F5A9D0", "#FFD66B", "#B59CF0"][i]} stroke={INK} strokeWidth="1.8" /></g>)}</g>);
      default:
        return <circle cx="24" cy="24" r="14" fill={c || "#EEE7FF"} stroke={INK} strokeWidth="2.2" />;
    }
  })();
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {body}
      <Mark mark={mark} />
    </svg>
  );
}

/* ------------------------------------------------------------------ shapes */

export function ShapeGlyph({ shape, rotation = 0, mirror = false, size = "m", px = 84, title }: { shape: string; rotation?: number; mirror?: boolean; size?: string; px?: number; title?: string }) {
  const scale = size === "s" ? 0.62 : 1;
  const paths: Record<string, React.ReactNode> = {
    circle: <circle cx="0" cy="0" r="26" />,
    square: <rect x="-24" y="-24" width="48" height="48" rx="4" />,
    triangle: <path d="M0 -28 L28 22 L-28 22Z" strokeLinejoin="round" />,
    hexagon: <path d="M-26 0 L-13 -23 L13 -23 L26 0 L13 23 L-13 23Z" strokeLinejoin="round" />,
    star: <polygon points={Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 12 : 28; return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(" ")} strokeLinejoin="round" />,
    arrow: <path d="M-26 -8 H6 V-20 L28 0 L6 20 V8 H-26Z" strokeLinejoin="round" />,
    lshape: <path d="M-20 -26 H-4 V10 H22 V26 H-20Z" strokeLinejoin="round" />,
  };
  const fill = { circle: "#7EC8F5", square: "#F5A9D0", triangle: "#B59CF0", hexagon: "#80D4B2", star: "#FFD66B", arrow: "#FF9860", lshape: "#B59CF0" }[shape] || "#EEE7FF";
  return (
    <svg width={px} height={px} viewBox="-40 -40 80 80" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <g transform={`rotate(${rotation}) scale(${mirror ? -scale : scale} ${scale})`} fill={fill} stroke={INK} strokeWidth="3">
        {paths[shape] || paths.circle}
      </g>
    </svg>
  );
}
