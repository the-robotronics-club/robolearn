import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Round, Shape } from "./lab";

const WIDE = 640, INK = "#13212e", ORANGE = "#f47230";
const LOOK: Record<string, { color: string; opacity?: number; dash?: string }> = {
  white: { color: "#fff" }, soft: { color: "#fff", opacity: 0.28 }, faint: { color: "#fff", opacity: 0.38 }, trail: { color: "#fff", opacity: 0.7, dash: "0.1 9" },
  orange: { color: ORANGE }, path: { color: ORANGE }, yellow: { color: "#ffd04f" }, ink: { color: INK },
};
const look = (style: string) => LOOK[style] ?? LOOK.white;
const deg = (radians: number) => (radians * 180) / Math.PI;

const Eye = ({ x, y, r }: { x: number; y: number; r: number }) => <><circle cx={x} cy={y} r={r} fill={INK} /><circle cx={x + r * 0.28} cy={y - r * 0.1} r={r * 0.45} fill="#fff" /></>;

/** A picture, from six hexadecimal digits per dot. */
function paint(across: number, dots: string): string {
  const canvas = document.createElement("canvas");
  const down = dots.length / 6 / across;
  canvas.width = across;
  canvas.height = down;
  const pen = canvas.getContext("2d")!, image = pen.createImageData(across, down);
  for (let i = 0; i < across * down; i++) {
    const colour = parseInt(dots.slice(i * 6, i * 6 + 6), 16);
    image.data.set([colour >> 16, (colour >> 8) & 255, colour & 255, 255], i * 4);
  }
  pen.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

/** Turns shapes into SVG. Theirs are in metres with y pointing up, ours in pixels with y pointing down. */
function artist([x0, , x1, y1]: Round["view"]) {
  const s = WIDE / (x1 - x0), X = (x: number) => (x - x0) * s, Y = (y: number) => (y1 - y) * s;
  const points = (list: number[]) => { let d = ""; for (let i = 0; i + 1 < list.length; i += 2) d += `${i ? "L" : "M"}${X(list[i]).toFixed(1)} ${Y(list[i + 1]).toFixed(1)}`; return d; };
  const kinds: Record<string, (...a: any[]) => ReactNode> = {
    line: (style, width, ...p) => <path d={points(p)} fill="none" stroke={look(style).color} opacity={look(style).opacity} strokeDasharray={look(style).dash} strokeWidth={width} />,
    fill: (style, ...p) => <path d={`${points(p)}Z`} fill={look(style).color} opacity={look(style).opacity} />,
    dot: (style, x, y, r) => <circle cx={X(x)} cy={Y(y)} r={r * s} fill={look(style).color} opacity={look(style).opacity} />,
    dots: (style, r, ...p) => { let d = ""; for (let i = 0; i + 1 < p.length; i += 2) d += `M${X(p[i]).toFixed(1)} ${Y(p[i + 1]).toFixed(1)}h0.01`; return <path d={d} stroke={look(style).color} strokeWidth={2 * r * s} opacity={0.75} />; },
    box: (style, x, y, w, h) => <rect x={X(x)} y={Y(y + h)} width={w * s} height={h * s} rx={6} fill={look(style).color} />,
    text: (style, x, y, words) => <text x={X(x)} y={Y(y)} textAnchor="middle" dominantBaseline="middle" fill={look(style).color}>{words}</text>,
    cross: (_style, x, y, r) => { const d = `M${X(x - r)} ${Y(y - r)}L${X(x + r)} ${Y(y + r)}M${X(x - r)} ${Y(y + r)}L${X(x + r)} ${Y(y - r)}`; return <><path d={d} stroke={INK} strokeWidth={11} /><path d={d} stroke="#ffd04f" strokeWidth={5} /></>; },
    pixels: (ax, ay, bx, by, across, dots) => <image href={paint(across, dots)} x={X(ax)} y={Y(by)} width={(bx - ax) * s} height={(by - ay) * s} preserveAspectRatio="none" style={{ imageRendering: "pixelated" }} />,
    cup: (x, y, size) => <g transform={`translate(${X(x)} ${Y(y)}) scale(${(size * s) / 50})`}><path d="M12-13h9a9 9 0 0 1 0 22H12" fill="none" stroke={ORANGE} strokeWidth="6" /><rect x="-22" y="-24" width="36" height="46" rx="6" fill={ORANGE} /></g>,
    rover: (x, y, heading, size) => (
      <g transform={`translate(${X(x)} ${Y(y)}) rotate(${-deg(heading)}) scale(${(size * s) / 100})`}>
        {[-38, 10].map((a) => [-46, 32].map((b) => <rect key={`${a}${b}`} x={a} y={b} width="28" height="14" rx="5" fill={INK} />))}
        <rect x="-50" y="-34" width="100" height="68" rx="18" fill="#fff" /><Eye x={20} y={0} r={17} /><circle cx="-28" r="8" fill={ORANGE} />
      </g>
    ),
    drone: (x, y, tilt, size) => (
      <g transform={`translate(${X(x)} ${Y(y)}) rotate(${-deg(tilt)}) scale(${(size * s) / 252})`}>
        <path d="M-30-2-84-12M30-2l54-10M-18 14l-8 22M18 14l8 22M-38 36h24M14 36h24" stroke="#fff" strokeWidth="8" /><path d="M-84-14v-12M84-14v-12" stroke="#fff" strokeWidth="6" />
        <g fill="#fff" opacity="0.4"><ellipse cx="-84" cy="-28" rx="42" ry="6" /><ellipse cx="84" cy="-28" rx="42" ry="6" /></g>
        <circle cx="-84" cy="-11" r="9" fill={ORANGE} /><circle cx="84" cy="-11" r="9" fill={ORANGE} /><rect x="-42" y="-22" width="84" height="42" rx="20" fill="#fff" /><Eye x={14} y={-1} r={13} />
      </g>
    ),
    arm: (ax, ay, bx, by, cx, cy) => (
      <>
        <path d={`M${X(ax) - 26} ${Y(0)}h52`} stroke="#fff" strokeWidth="13" /><path d={points([ax, ay, bx, by])} stroke="#fff" strokeWidth="13" />
        <g transform={`translate(${X(cx)} ${Y(cy)}) rotate(${deg(Math.atan2(Y(cy) - Y(by), X(cx) - X(bx)))})`}>
          <path d={`M${-Math.hypot(X(cx) - X(bx), Y(cy) - Y(by))} 0H-30`} stroke="#fff" strokeWidth="13" /><path d="M-16-9-1-15M-16 9l15 6" stroke="#fff" strokeWidth="6" /><rect x="-46" y="-16" width="38" height="32" rx="14" fill="#fff" /><Eye x={-25} y={0} r={9.500} />
        </g>
        <circle cx={X(ax)} cy={Y(ay)} r="9" fill={ORANGE} /><circle cx={X(bx)} cy={Y(by)} r="9" fill={ORANGE} />
      </>
    ),
    walker: (x, y, foot, other, side, fell) => {
      const leg = (f: number, opacity: number) => { const hx = X(x), hy = Y(y) + 14, fx = X(f), fy = Y(0) - 5, bend = Math.min(30, Math.max(6, 0.2 * (fy - hy))); return <g key={opacity} opacity={opacity}><path d={`M${hx} ${hy}L${(hx + fx) / 2 + side * bend} ${(hy + fy) / 2}L${fx} ${fy}`} fill="none" stroke="#fff" strokeWidth="9" /><path d={`M${fx - 9} ${fy}h18`} stroke={ORANGE} strokeWidth="9" /></g>; };
      return <>{!fell && leg(foot, 0.55)}{!fell && leg(other, 1)}<g transform={`translate(${X(x)} ${Y(y)}) rotate(${fell ? side * 78 : 0}) scale(${side} 1)`}><rect x="-31" y="-24" width="62" height="48" rx="17" fill="#fff" /><Eye x={12} y={-1} r={12} /><path d="M-8-24v-13" stroke="#fff" strokeWidth="5" /><circle cx="-8" cy="-39" r="5" fill={ORANGE} /></g></>;
    },
    push: (x, y, side, size) => <path transform={`translate(${X(x)} ${Y(y)}) scale(${side} 1)`} d={`M${-size * s} 0H-8M-24-15-6 0l-18 15`} fill="none" stroke="#ffd04f" strokeWidth="9" />,
    burst: (x, y, size) => <path transform={`translate(${X(x)} ${Y(y)}) scale(${(size * s) / 20})`} d="M0-20 5-7 18-10 9 0l10 10-14-3-5 13-5-13-14 3 10-10-9-10 13 3z" fill="#ffd04f" />,
    face: (x, y, r) => <><circle cx={X(x)} cy={Y(y)} r={r * s} fill="#fff" stroke={INK} strokeWidth="2" /><Eye x={X(x) + r * s * 0.2} y={Y(y)} r={r * s * 0.55} /></>,
  };
  return ([kind, ...rest]: Shape, key: number) => <g key={key}>{kinds[kind]?.(...rest)}</g>;
}

/** What never moves is drawn once. */
const Still = memo(function Still({ round }: { round: Round }) {
  const draw = artist(round.view);
  return <>{round.still.filter((s) => s[0] !== "trail").map(draw)}</>;
});

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Plays what happened. Several rounds play one after the other, until somebody takes over. */
export function Replay({ rounds, first }: { rounds: Round[]; first: number }) {
  const [at, setAt] = useState(first);
  const round = rounds[at];
  const last = round.frames.length - 1;
  const [frame, setFrame] = useState(() => (calm() ? last : 0));
  const [playing, setPlaying] = useState(() => !calm());
  const auto = useRef(!calm());
  const draw = useMemo(() => artist(round.view), [round]);
  const from = useRef(frame);
  from.current = frame;

  const show = (n: number, mine: boolean) => { if (mine) auto.current = false; setAt(n); setFrame(calm() ? rounds[n].frames.length - 1 : 0); setPlaying(!calm()); };
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const start = performance.now() - (from.current / round.fps) * 1000;
    const step = (t: number) => {
      const n = Math.max(0, Math.floor(((t - start) / 1000) * round.fps));
      setFrame(Math.min(n, last));
      if (n >= last) setPlaying(false); else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, round]);
  useEffect(() => {
    if (playing || frame < last || !auto.current || at + 1 >= rounds.length) return;
    const timer = setTimeout(() => show(at + 1, false), 900);
    return () => clearTimeout(timer);
  }, [playing, frame, at]);

  const high = (WIDE * (round.view[3] - round.view[1])) / (round.view[2] - round.view[0]);
  return (
    <div className="replay">
      {rounds.length > 1 && (
        <div className="rounds" role="group" aria-label="What to replay">
          {rounds.map((r, n) => <button key={n} aria-pressed={n === at} onClick={() => show(n, true)}>{r.name}</button>)}
        </div>
      )}
      <svg viewBox={`0 0 ${WIDE} ${high.toFixed(0)}`} role="img" aria-label={`Replay: ${round.name}`}>
        <Still round={round} />
        {round.still.map((s, i) => s[0] === "trail" && draw([s[1], s[2], s[3], ...s[4].slice(0, 2 * Math.max(1, Math.round((s[4].length / 2) * ((frame + 1) / (last + 1)))))], i))}
        {round.frames[frame].map(draw)}
      </svg>
      <div className="controls">
        <button aria-label={playing ? "Pause" : "Play"} onClick={() => { auto.current = false; if (!playing && frame >= last) setFrame((from.current = 0)); setPlaying(!playing); }}>
          <svg viewBox="0 0 24 24" aria-hidden>{playing ? <path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" /> : <path d="M8 5l11 7-11 7z" />}</svg>
        </button>
        <input type="range" aria-label="Moment" min={0} max={last} value={frame} onChange={(e) => { auto.current = false; setPlaying(false); setFrame(+e.target.value); }} />
      </div>
    </div>
  );
}
