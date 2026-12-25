import type { ReactNode } from "react";

/** The mascot: the robot arm from the logo, with an eye. Its limbs take the text colour, its joints stay orange. */
export const NAME = "Servo";

type Pose = [shoulder: number, elbow: number, neck: number];
type Eye = "open" | "closed" | "happy";

const EYES: Record<Eye, ReactNode> = {
  open: <g className="eye"><circle cx="9" r="8.5" /><circle className="pupil" cx="11.5" cy="-1" r="4" /></g>,
  closed: <path className="lid" d="M2 0q7 6 14 0" />,
  happy: <path className="lid" d="M0 4q8-13 16 0" />,
};

/** The arm itself, 120 units high, standing at (56, 110). What it holds is drawn from the middle of its head, facing right. */
export function Arm({ pose: [a, b, c], eye = "open", grip = 9, children }: { pose: Pose; eye?: Eye; grip?: number; children?: ReactNode }) {
  return (
    <g className="arm">
      <path d="M36 110h40M56 110V84" />
      <g className="a" style={{ translate: "56px 84px", rotate: `${a}deg` }}>
        <path d="M0 0v-34" />
        <g className="b" style={{ translate: "0 -34px", rotate: `${b}deg` }}>
          <path d="M0 0v-28" />
          <g className="c" style={{ translate: "0 -28px", rotate: `${c}deg` }}>
            <g className="head">
              {children}
              <g className="fingers"><path d={`M22-7 34-${grip}`} /><path d={`M22 7 34 ${grip}`} /></g>
              <rect className="skull" x="-10" y="-14.500" width="35" height="29" rx="13" />
              <g style={{ transformOrigin: "8px 0", rotate: eye === "happy" ? `${-(a + b + c)}deg` : undefined }}>{EYES[eye]}</g>
            </g>
          </g>
          <circle className="joint" r="8" />
        </g>
        <circle className="joint" r="8" />
      </g>
    </g>
  );
}

const IDLE: Pose = [-25, 65, -40];
const MOODS = {
  idle: { pose: IDLE },
  nervous: { pose: IDLE },
  wave: { pose: [-6, 16, -28], eye: "happy", grip: 15 },
  shrug: { pose: [-25, 65, -20], grip: 17 },
  lost: { pose: [-20, 78, -14] },
  away: { pose: IDLE, eye: "closed" },
  happy: { pose: [-16, 40, -42], eye: "happy", grip: 14 },
  dance: { pose: [-16, 40, -42], eye: "happy", grip: 14 },
} satisfies Record<string, { pose: Pose; eye?: Eye; grip?: number }>;
export type Mood = keyof typeof MOODS;

export function Servo({ mood = "idle", size = 120 }: { mood?: Mood; size?: number }) {
  return (
    <svg className={`servo ${mood}`} viewBox="0 0 124 118" width={size} height={(size * 118) / 124} aria-hidden>
      <Arm {...MOODS[mood]} />
      {mood === "nervous" && <path className="sweat" d="M40 8q-7 10 0 11 7-1 0-11zM26 24q-5 8 0 9 5-1 0-9z" />}
      {mood === "shrug" && <text x="98" y="28">?</text>}
      {mood === "lost" && (
        <g className="map">
          <path d="M72 72 88 66 104 72 120 66V96L104 102 88 96 72 102zM88 66v30M104 72v30" />
          <path className="route" d="M78 94q8-18 18-10t18-8" />
        </g>
      )}
    </svg>
  );
}

/** Something to say when there is nothing to show. */
export function Scene({ mood, children }: { mood: Mood; children: ReactNode }) {
  return <div className="scene"><Servo mood={mood} size={130} /><div>{children}</div></div>;
}
