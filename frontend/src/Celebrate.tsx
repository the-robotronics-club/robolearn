import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { challengeKey, events, itemsOf, projectKey, type Library, type Path, type Tick } from "./api";
import { tint } from "./art";
import { NAME, Servo, type Mood } from "./Servo";

interface Party { id: number; mood: Mood; confetti: number; title: string; text: ReactNode; path?: Path }

const pick = (lines: string[]) => lines[Math.floor(Math.random() * lines.length)];
const BUILT = [
  "It works! Quick, take a video before it changes its mind.",
  `${NAME} is dancing, and ${NAME} doesn’t even have legs.`,
  "Somewhere, a robot just shed a single drop of oil.",
  "You may now start sentences with “As a roboticist, …”.",
];

const SOLVED = [
  "The robot thinks it did this alone. Let it.",
  "Your code said what it meant and meant what it said. That’s rare.",
  `${NAME} read your code twice and nodded slowly.`,
];

const keysOf = (path: Path, stage?: number) => itemsOf(path).filter((x) => stage === undefined || x.place.startsWith(`${stage + 1}-`)).map((x) => x.key);
const whole = (keys: string[], done: Set<string>) => keys.length > 0 && keys.every((k) => done.has(k));

/** What a tick has just completed: a path, a project or a stage, in that order. Single tutorials pass quietly. */
function won(library: Library, before: Set<string>, after: Set<string>): Omit<Party, "id"> | null {
  const solved = library.challenges.find((c) => after.has(challengeKey(c)) && !before.has(challengeKey(c)));
  if (solved) {
    const left = library.challenges.filter((c) => !after.has(challengeKey(c))).length;
    return { mood: "dance", confetti: left ? 26 : 44, title: `You solved “${solved.title}”!`,
      text: left ? <>{pick(SOLVED)} <Link to="/challenges">{left === 1 ? "One more robot needs" : `${left} more robots need`} you</Link></> : `That was all ${library.challenges.length} of them. ${NAME} would like your autograph.` };
  }
  const paths = library.paths.filter((p) => !p.shelf);
  const here = paths.findIndex((p) => location.pathname === `/paths/${p.slug}`);
  if (here > 0) paths.unshift(...paths.splice(here, 1));
  const now = (keys: string[]) => whole(keys, after) && !whole(keys, before);

  const path = paths.find((p) => now(keysOf(p)));
  if (path) {
    return { mood: "dance", confetti: 44, path, title: `You finished ${path.title}!`,
      text: <>Every tutorial and every project. We checked twice, because we were impressed. <Link to="/">What’s next?</Link></> };
  }
  for (const p of paths) {
    const at = p.stages.findIndex((_, i) => now(keysOf(p, i)));
    const next = p.stages.findIndex((_, i) => !whole(keysOf(p, i), after));
    const onwards = next >= 0 && <Link to={`/paths/${p.slug}#stage-${next + 1}`}>Next stop: {p.stages[next].title}</Link>;
    const built = p.stages.find((s) => s.project && now([projectKey(p, s.project)]))?.project;
    if (built) {
      return { mood: "dance", confetti: 26, path: p, title: `You built “${built.title}”!`,
        text: <>{pick(BUILT)} {at >= 0 && <>That’s stage {at + 1} finished too. {onwards} or </>}<Link to={`/gallery?for=${encodeURIComponent(projectKey(p, built))}`}>{at >= 0 ? "show it off" : "Show it off"} in the gallery</Link></> };
    }
    if (at >= 0) return { mood: "dance", confetti: 26, path: p, title: `Stage ${at + 1} finished!`, text: <>“{p.stages[at].title}” is behind you. {onwards}</> };
  }
  return null;
}

/** The mascot's corner: it waves when someone signs in, and dances when they finish something. */
export function Celebrate() {
  const [party, setParty] = useState<Party | null>(null);
  const [held, hold] = useState(false);
  const count = useRef(0);
  useEffect(() => {
    const show = (p: Omit<Party, "id">) => { hold(false); setParty({ ...p, id: ++count.current }); };
    const tick = (e: Event) => {
      const { library, before, after } = (e as CustomEvent<Tick>).detail;
      const p = won(library, before, after);
      if (p) show(p);
    };
    const hello = (e: Event) => {
      const { name, fresh } = (e as CustomEvent<{ name: string; fresh: boolean }>).detail;
      show({ mood: "wave", confetti: 0, title: fresh ? `Nice to meet you, ${name}!` : `There you are, ${name}!`,
        text: fresh ? `I’m ${NAME}. I hold things, mostly your place.` : `${NAME} kept your place and touched nothing. Almost nothing.` });
    };
    events.addEventListener("tick", tick);
    events.addEventListener("hello", hello);
    return () => { events.removeEventListener("tick", tick); events.removeEventListener("hello", hello); };
  }, []);
  useEffect(() => {
    if (!party || held) return;
    const timer = setTimeout(() => setParty(null), 9000);
    return () => clearTimeout(timer);
  }, [party, held]);
  return (
    <div className="corner" role="status">
      {party && (
        <div key={party.id} className="party" style={party.path && tint(party.path)} onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
          <Servo mood={party.mood} size={92} />
          <div><strong>{party.title}</strong><p onClick={(e) => (e.target as HTMLElement).closest("a") && setParty(null)}>{party.text}</p></div>
          <button className="ghost" aria-label="Close" onClick={() => setParty(null)}>✕</button>
          <Confetti n={party.confetti} />
        </div>
      )}
    </div>
  );
}

/** Nuts, bolts and washers. */
function Confetti({ n }: { n: number }) {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const spread = (i * 0.618) % 1;
        const style = { "--x": `${(spread - 0.5) * 34}rem`, "--up": `${-9 - ((i * 7) % 10)}rem`, "--turn": `${((i * 137) % 720) - 360}deg`, "--wait": `${(i % 7) * 60}ms` } as CSSProperties;
        return (
          <svg key={i} viewBox="0 0 20 20" className={`k${i % 4}`} style={style}>
            {i % 3 === 0 ? <path fillRule="evenodd" d="M5.500 2h9L19 10l-4.500 8h-9L1 10zM10 6.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z" />
              : i % 3 === 1 ? <path d="M5 1h10v5h-2.500v13h-5V6H5z" />
              : <path fillRule="evenodd" d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" />}
          </svg>
        );
      })}
    </div>
  );
}
