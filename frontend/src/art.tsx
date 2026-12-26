import type { CSSProperties, ReactNode } from "react";
import type { Path } from "./api";
import { Arm } from "./Servo";

const INK = "#13212e", ORANGE = "#f47230";
const Ground = ({ y = 164 }: { y?: number }) => <path className="faint" d={`M18 ${y}h364`} strokeWidth="4" />;
const Eye = ({ x, y, r = 9 }: { x: number; y: number; r?: number }) => <><circle cx={x} cy={y} r={r} fill={INK} /><circle cx={x + r * 0.28} cy={y - r * 0.1} r={r * 0.45} fill="#fff" /></>;
const Cloud = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <path className="soft" transform={`translate(${x} ${y}) scale(${s})`} d="M0 0a12 12 0 0 1 4-23 18 18 0 0 1 34-5 14 14 0 0 1 22 13 8 8 0 0 1 0 15z" />;
const Mug = ({ fill = "#fff" }: { fill?: string }) => <><path d="M34 8h13a8 8 0 0 1 0 20H34" fill="none" stroke={fill} strokeWidth="6" /><rect width="36" height="42" rx="5" fill={fill} /></>;
const Box = ({ x, y, s = 26 }: { x: number; y: number; s?: number }) => <><rect x={x} y={y} width={s} height={s} rx="3" fill={ORANGE} /><path d={`M${x + s / 2} ${y}v${s * 0.36}`} stroke={INK} strokeWidth="4" /></>;

/** Each path has its own colour and scene, drawn in the style of the logo on a 400 by 190 canvas. */
const SCENES: Record<string, { tint: string; scene: ReactNode }> = {
  drones: {
    tint: "#1c6ba8",
    scene: (
      <>
        <Cloud x={300} y={62} s={1.1} /><Cloud x={34} y={66} s={0.8} /><Ground />
        <path className="trail" d="M36 160q14-46 28 0 12-34 24 0 10-24 20 0 30-2 58-34" />
        <g transform="translate(232 98) rotate(-9)">
          <path d="M-30-2-84-12M30-2l54-10M-18 14l-8 22M18 14l8 22M-38 36h24M14 36h24" stroke="#fff" strokeWidth="7" />
          <path d="M-84-14v-12M84-14v-12" stroke="#fff" strokeWidth="5" />
          <ellipse className="soft" cx="-84" cy="-28" rx="42" ry="5" /><ellipse className="soft" cx="84" cy="-28" rx="42" ry="5" />
          <circle cx="-84" cy="-11" r="8" fill={ORANGE} /><circle cx="84" cy="-11" r="8" fill={ORANGE} />
          <rect x="-40" y="-20" width="80" height="38" rx="18" fill="#fff" /><Eye x={16} y={-1} r={11} />
          <g transform="translate(-20 -4) rotate(38)"><rect x="-13" y="-5" width="26" height="10" rx="5" fill={ORANGE} /><path d="M-3-5v10M3-5v10" stroke="#fff" strokeWidth="1.500" /></g>
        </g>
      </>
    ),
  },
  foundations: {
    tint: "#1c7351",
    scene: (
      <>
        <Ground />
        <rect x="36" y="34" width="178" height="112" rx="8" fill={INK} /><path d="M36 54h178" className="faint" strokeWidth="2" />
        <circle cx="49" cy="44" r="3.500" fill={ORANGE} /><circle cx="61" cy="44" r="3.500" className="soft" /><circle cx="73" cy="44" r="3.500" className="soft" />
        <g fill="#fff" fontFamily="ui-monospace, Menlo, Consolas, monospace" fontSize="14" fontWeight="600">
          <text x="50" y="78">$ sudo eat carrot</text><text x="50" y="100" opacity="0.7">carrot: not found</text><text x="50" y="122">$ <tspan fill={ORANGE}>▍</tspan></text>
        </g>
        <path d="M125 146v18M92 164h66" stroke={INK} strokeWidth="9" />
        <g transform="translate(228 32) scale(1.200)">
          <Arm pose={[-20, 58, -30]} grip={10}><g transform="translate(37 2) rotate(24)"><path d="M-5-11l-8-13M0-11v-18M5-11l8-13" stroke="#9fe0b8" strokeWidth="5" /><path d="M-11-9Q0-16 11-9L2 37q-2 4-4 0z" fill={ORANGE} stroke="none" /><path d="M-8 3h7M1 14h5" stroke={INK} strokeWidth="2" opacity="0.5" /></g></Arm>
        </g>
      </>
    ),
  },
  microcontrollers: {
    tint: "#56691c",
    scene: (
      <>
        <Ground />
        <rect x="22" y="126" width="104" height="38" rx="5" fill="#fff" />{[0, 1, 2, 3, 4, 5, 6].map((i) => <path key={i} d={`M${34 + i * 13} 137v0M${34 + i * 13} 146v0M${34 + i * 13} 155v0`} stroke={INK} strokeWidth="4.500" opacity="0.45" />)}
        <path d="M60 137C56 84 100 70 142 84" fill="none" stroke={ORANGE} strokeWidth="5" /><path d="M99 137c-4-26 14-38 43-32" fill="none" stroke="#fff" strokeWidth="5" />
        <path d="M162 118v24l-12 20M186 118v24l-4 20M210 118v24l-10 20M234 118v24l6 20M258 118v24l-2 20" fill="none" stroke="#fff" strokeWidth="7" />
        <rect x="140" y="58" width="136" height="68" rx="9" fill={INK} /><circle cx="157" cy="75" r="4.500" fill={ORANGE} /><path d="M158 98h44M158 110h30" stroke="#fff" strokeWidth="4" opacity="0.35" />
        <circle cx="242" cy="86" r="21" fill="#fff" /><Eye x={248} y={85} r={11} />
        <path d="M276 100c22 2 20 40 50 40M326 116v48M344 116v48" fill="none" stroke="#fff" strokeWidth="5" />
        <path className="soft" d="M335 88m-46 0a46 46 0 1 0 92 0a46 46 0 1 0-92 0" /><path d="M317 114V84a18 18 0 0 1 36 0v30z" fill={ORANGE} /><rect x="311" y="108" width="48" height="11" rx="4" fill={ORANGE} />
        <path d="M335 42V28M371 56l10-10M299 56l-10-10" stroke="#fff" strokeWidth="5" />
      </>
    ),
  },
  "ground-robots": {
    tint: "#94590f",
    scene: (
      <>
        <Ground />
        <g className="line"><rect x="318" y="40" width="58" height="124" rx="3" /><path d="M318 71h58M318 102h58M318 133h58M347 40v31M333 71v31M361 71v31M347 102v31M333 133v31M361 133v31" /></g>
        <path className="trail" d="M30 164q40-26 90-8" /><path d="M96 173h54M112 181h42" className="faint" strokeWidth="4" />
        <path d="M232 104V80" stroke="#fff" strokeWidth="8" /><rect x="138" y="100" width="124" height="40" rx="11" fill="#fff" />
        <rect x="212" y="52" width="52" height="34" rx="16" fill="#fff" /><Eye x={245} y={69} r={10} />
        <path d="M160 100V72" stroke="#fff" strokeWidth="4" /><circle cx="160" cy="69" r="5" fill={ORANGE} />
        {[168, 232].map((x) => <g key={x}><circle cx={x} cy="142" r="21" fill={INK} stroke="#fff" strokeWidth="5" /><circle cx={x} cy="142" r="7" fill={ORANGE} /></g>)}
        <path d="M288 48v20" stroke={ORANGE} strokeWidth="8" /><circle cx="288" cy="82" r="4.500" fill={ORANGE} />
      </>
    ),
  },
  "robot-arms": {
    tint: "#1d4468",
    scene: (
      <>
        <Ground />
        <g opacity="0.22" transform="translate(66 9) scale(1.400)"><Arm pose={[-62, 70, -10]} /></g>
        <path className="trail" d="M100 40Q200-14 288 74" />
        <g transform="translate(66 9) scale(1.400)"><Arm pose={[14, 62, -44]} grip={15} /></g>
        <g transform="translate(276 122)"><Mug /><path d="M10-10q-5-7 0-13t0-13M25-10q-5-7 0-13t0-13" className="faint" strokeWidth="4" /></g>
      </>
    ),
  },
  vision: {
    tint: "#64409a",
    scene: (
      <>
        <Ground />
        <path className="soft" d="M150 90 372 22v142H262z" opacity="0.5" />
        <path d="M84 118l-22 46M96 118l22 46" stroke="#fff" strokeWidth="8" />
        <rect x="30" y="58" width="104" height="64" rx="14" fill="#fff" /><rect x="48" y="44" width="34" height="18" rx="5" fill="#fff" />
        <rect x="122" y="66" width="30" height="48" rx="8" fill={INK} stroke="#fff" strokeWidth="5" /><Eye x={84} y={90} r={18} /><circle cx="118" cy="70" r="4.500" fill={ORANGE} />
        <g transform="translate(274 104) scale(1.300)"><Mug /></g>
        <rect x="258" y="88" width="96" height="84" rx="3" fill="none" stroke={ORANGE} strokeWidth="5" />
        <rect x="255.500" y="62" width="88" height="27" rx="3" fill={ORANGE} /><text x="264" y="81" fill={INK} fontSize="17" fontWeight="600">cat? 51%</text>
      </>
    ),
  },
  navigation: {
    tint: "#0d716d",
    scene: (
      <>
        <path d="M48 46 146 28v128L48 174z" fill="#fff" /><path d="M146 28l104 18v128l-104-18z" fill="#dcebea" /><path d="M250 46l102-18v128l-102 18z" fill="#fff" />
        <path d="M80 64v44h40M186 60v40h-22M224 160v-36M280 66h36M280 66v34M326 124h-40" fill="none" stroke="#0d716d" strokeWidth="7" opacity="0.55" />
        <path d="M88 142q36 4 52-24t40 4q22 22 38-16t44 8 48-20" fill="none" stroke={ORANGE} strokeWidth="6" strokeDasharray="1 12" />
        <path d="M312 92c-16-20-20-28-20-36a20 20 0 0 1 40 0c0 8-4 16-20 36z" fill={ORANGE} /><circle cx="312" cy="56" r="7" fill="#fff" />
        <circle cx="80" cy="140" r="19" fill={INK} /><circle cx="86" cy="138" r="9" fill="#fff" /><circle cx="89" cy="137" r="4" fill={INK} />
        {[[52, 118], [104, 164], [60, 164], [108, 118]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.500" fill={INK} opacity="0.45" />)}
      </>
    ),
  },
  rovers: {
    tint: "#8f3b1b",
    scene: (
      <>
        <circle className="soft" cx="352" cy="38" r="15" />
        <path className="faint" d="M18 166q46-10 92 0t96-2q40-8 74 2t102-4" fill="none" strokeWidth="4" />
        <path d="M206 165l10-24 16-13 22 3 13 17 5 18z" fill={INK} opacity="0.55" />
        <path d="M334 164V72" stroke="#fff" strokeWidth="6" /><path d="M278 74h92v30h-92l-14-15z" fill="#fff" /><text x="280" y="86" fill={INK} fontSize="11" fontWeight="600">Mandi</text><text x="280" y="99" fill={INK} fontSize="11" fontWeight="600">225 million km</text>
        <g transform="rotate(-8 150 100)">
          <rect x="54" y="66" width="34" height="22" rx="4" fill={ORANGE} /><path d="M62 66v22M70 66v22M78 66v22" stroke={INK} strokeWidth="2.500" opacity="0.5" />
          <rect x="80" y="74" width="128" height="30" rx="8" fill="#fff" /><path d="M96 74h70" stroke={INK} strokeWidth="5" opacity="0.35" />
          <path d="M184 76V60" stroke="#fff" strokeWidth="7" /><rect x="162" y="35" width="56" height="32" rx="15" fill="#fff" /><Eye x={198} y={51} r={10} />
          <path d="M100 74V52" stroke="#fff" strokeWidth="4" /><circle cx="100" cy="49" r="5" fill={ORANGE} />
        </g>
        <path d="M150 98 226 112M150 98l-46 22M76 146l28-26 44 26" fill="none" stroke="#fff" strokeWidth="8" /><circle cx="150" cy="98" r="7" fill={ORANGE} /><circle cx="104" cy="120" r="6" fill={ORANGE} />
        {[[74, 147], [148, 147], [230, 111]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r="17" fill={INK} stroke="#fff" strokeWidth="5" /><circle cx={x} cy={y} r="5.500" fill={ORANGE} /></g>)}
      </>
    ),
  },
  legged: {
    tint: "#9c3053",
    scene: (
      <>
        <Ground />
        <path d="M122 78q-26-6-22-34" stroke="#fff" strokeWidth="7" /><path d="M82 52q-4-10 2-18M70 58q-8-16 2-32" className="faint" strokeWidth="4" />
        <path d="M150 92l-18 32 12 38M172 92l-4 34-14 36" stroke="#fff" strokeWidth="8" opacity="0.6" /><path d="M136 92l-16 34 14 36M222 92l16 34-10 36M240 90l34 16 18 26" stroke="#fff" strokeWidth="9" />
        <path d="M236 74l26-28" stroke="#fff" strokeWidth="11" /><rect x="114" y="62" width="140" height="38" rx="17" fill="#fff" />
        <rect x="248" y="22" width="60" height="38" rx="17" fill="#fff" /><Eye x={284} y={40} r={11} /><path d="M260 26l-8-15" stroke="#fff" strokeWidth="6" />
        {[[120, 126], [238, 126], [274, 106]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="8" fill={ORANGE} />)}
        <circle cx="336" cy="142" r="20" fill={ORANGE} /><path d="M319 133q17 10 34 0M319 152q17-9 34 0" fill="none" stroke="#fff" strokeWidth="3.500" />
      </>
    ),
  },
  industrial: {
    tint: "#4a5763",
    scene: (
      <>
        <Ground />
        <rect x="-10" y="126" width="150" height="24" rx="12" fill={INK} />{[8, 38, 68, 98, 126].map((x) => <circle key={x} cx={x} cy="138" r="6" className="soft" />)}<path d="M18 150v14M112 150v14" stroke={INK} strokeWidth="8" />
        <Box x={10} y={98} s={28} /><Box x={58} y={98} s={28} />
        <g transform="translate(112 16) scale(1.340)">
          <Arm pose={[-14, 66, -20]} grip={11}>
            <rect x="31" y="-11" width="22" height="22" rx="3" fill={ORANGE} stroke="none" />
            <path d="M-11-11a18 17 0 0 1 36 0z" fill="#ffd04f" stroke="none" /><path d="M-13-12h46" stroke="#ffd04f" strokeWidth="5" />
          </Arm>
        </g>
        <path d="M284 160h92M292 160v4M330 160v4M368 160v4" stroke="#fff" strokeWidth="7" /><Box x={288} y={128} s={28} /><Box x={318} y={128} s={28} /><Box x={348} y={128} s={28} /><Box x={348} y={98} s={28} /><Box x={318} y={98} s={28} />
      </>
    ),
  },
  swarms: {
    tint: "#3a429b",
    scene: (
      <>
        <Cloud x={24} y={52} s={0.7} /><Cloud x={318} y={176} s={0.8} />
        {[[312, 88], [256, 58], [256, 118], [200, 34], [200, 144], [144, 58], [88, 34], [88, 144]].map(([x, y]) => (
          <g key={`${x} ${y}`}><path d={`M${x - 24} ${y}h-14`} className="faint" strokeWidth="4" /><ellipse cx={x} cy={y - 21} rx="19" ry="3.500" className="soft" /><path d={`M${x} ${y - 10}v-10`} stroke="#fff" strokeWidth="4" /><circle cx={x} cy={y} r="15" fill="#fff" /><Eye x={x + 5} y={y} r={7} /></g>
        ))}
        <g transform="translate(144 112)"><path d="M24 0h14" className="faint" strokeWidth="4" /><ellipse cy="-21" rx="19" ry="3.500" className="soft" /><path d="M0-10v-10" stroke={ORANGE} strokeWidth="4" /><circle r="15" fill={ORANGE} /><circle cx="-5" r="7" fill={INK} /><circle cx="-7" cy="-1" r="3.200" fill="#fff" /></g>
      </>
    ),
  },
  "robot-learning": {
    tint: "#7a2f6c",
    scene: (
      <>
        <Ground />
        <path d="M30 32h134a12 12 0 0 1 12 12v28a12 12 0 0 1-12 12H84l-22 20 2-20H30a12 12 0 0 1-12-12V44a12 12 0 0 1 12-12z" fill="#fff" />
        <text x="32" y="54" fill={INK} fontSize="18" fontWeight="600">The blue mug,</text><text x="32" y="74" fill={INK} fontSize="18" fontWeight="600">please.</text>
        <g transform="translate(330 122)"><Mug fill="#86c5f4" /></g><g transform="translate(262 122)"><Mug fill={ORANGE} /></g>
        <g transform="translate(112 9) scale(1.400)"><Arm pose={[10, 66, -44]} grip={15} /></g>
      </>
    ),
  },
  "books-and-courses": {
    tint: "#75462f",
    scene: (
      <>
        <Ground />
        {[["#fff", 44, 146, 128], [ORANGE, 58, 126, 104], ["#dfc7b8", 48, 106, 118]].map(([fill, x, y, w]) => <g key={y as number}><rect x={x} y={y} width={w} height="18" rx="4" fill={fill as string} /><path d={`M${(x as number) + 14} ${y}v18`} stroke="#75462f" strokeWidth="4" /></g>)}
        <g transform="translate(52 1) scale(0.94)"><Arm pose={[-14, 84, -42]} /></g>
        <path d="M288 160q-34-22-68-6l18-52q30-12 56 8 26-20 56-8l18 52q-40-16-80 6z" fill="#fff" /><path d="M294 110l-6 48" stroke="#75462f" strokeWidth="4" />
        <path d="M250 118q18-4 32 4M244 134q18-4 34 4M308 122q14-8 32-4M306 138q18-8 38-4" stroke="#75462f" strokeWidth="4" opacity="0.5" fill="none" />
      </>
    ),
  },
};

/** For paths that instructors add: the mascot, on a colour picked by the name. */
const SPARE = ["#2f6d80", "#6d5a1f", "#6a3f6e", "#3f6b3a"];
const spare = (slug: string) => ({
  tint: SPARE[[...slug].reduce((n, c) => n + c.charCodeAt(0), 0) % SPARE.length],
  scene: <><Ground /><g transform="translate(112 12) scale(1.390)"><Arm pose={[-25, 65, -40]} /></g></>,
});
const look = (path: Pick<Path, "slug">) => SCENES[path.slug] ?? spare(path.slug);

/** Gives everything inside an element the colour of a path. */
export const tint = (path: Pick<Path, "slug">) => ({ "--path": look(path).tint }) as CSSProperties;

export function PathArt({ path }: { path: Path }) {
  const { tint, scene } = look(path);
  return <svg className="art" viewBox="0 0 400 190" preserveAspectRatio="xMidYMid slice" style={{ background: tint }} aria-hidden>{scene}</svg>;
}
