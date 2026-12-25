import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { challengeKey, challengesOf, itemsOf, useChallenge, useLibrary, useProgress, type Challenge, type Library, type Path } from "../api";
import { PathArt, tint } from "../art";
import CodeBox from "../lab/CodeBox";
import { prepare, run, type Phase, type Result } from "../lab/lab";
import { Replay } from "../lab/Replay";
import { Scene } from "../Servo";
import { ErrorText, Load, Notice, cap, useTitle } from "../ui";
import { count } from "../visits";

export default function ChallengePage() {
  const { slug = "" } = useParams();
  const code = useChallenge(slug);
  return (
    <Load query={useLibrary()}>
      {(library) => {
        const found = challengesOf(library).find((x) => x.challenge.slug === slug);
        if (!found) return <Scene mood="lost"><h1>There is no such challenge</h1><p>Which is a challenge of its own. <Link to="/challenges">See the ones that exist</Link></p></Scene>;
        return <Load query={code}>{(source) => <Bench key={slug} {...found} {...source} library={library} />}</Load>;
      }}
    </Load>
  );
}

/** Text in which `this` is code. */
const Text = ({ children }: { children: string }) => <>{children.split("`").map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</>;

const saved = (slug: string) => { try { return localStorage.getItem(`code:${slug}`); } catch { return null; } };
const save = (slug: string, code: string | null) => {
  try {
    if (code === null) localStorage.removeItem(`code:${slug}`); else localStorage.setItem(`code:${slug}`, code);
  } catch { /* private browsing: the code lasts until the page is closed */ }
};

const PHASES: Record<Phase, string> = {
  fetching: "Fetching Python, about 6 MB. Only the first time…",
  starting: "Waking up the robot…",
  running: "The robot is trying your code…",
};

function Bench({ challenge, path, stage, library, starter, check }: { challenge: Challenge; path?: Path; stage: number; library: Library; starter: string; check: string }) {
  useTitle(challenge.title);
  const { slug, goals } = challenge;
  const progress = useProgress();
  const key = challengeKey(challenge);
  const solved = progress.done.has(key);
  const [code, setCode] = useState(() => saved(slug) ?? starter);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [result, setResult] = useState<{ n: number; is: Result } | null>(null);
  const [trouble, setTrouble] = useState("");
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);

  const write = (next: string) => { setCode(next); save(slug, next === starter ? null : next); };
  const go = async () => {
    if (phase) return;
    setTrouble("");
    setPhase("starting");
    count(`run:${slug}`);
    try {
      const is = await run(code, check, goals.length, (p) => here.current && setPhase(p));
      if (!here.current) return;
      setResult((before) => ({ n: (before?.n ?? 0) + 1, is }));
      if (!is.error && is.goals.every((g) => g?.ok)) {
        count(`solved:${slug}`);
        if (!solved) progress.toggle(key, true);
      }
    } catch (e) {
      if (here.current) setTrouble((e as Error).message);
    } finally {
      if (here.current) setPhase(null);
    }
  };

  const is = result?.is;
  const won = is && !is.error && is.goals.every((g) => g?.ok);
  const failed = is?.goals.find((g) => g && !g.ok);
  const all = challengesOf(library);
  const next = [...all.slice(all.findIndex((x) => x.challenge.slug === slug) + 1), ...all].find((x) => x.challenge.slug !== slug && !progress.done.has(challengeKey(x.challenge)));
  const helps = useMemo(() => {
    const items = library.paths.flatMap(itemsOf);
    return challenge.helps.map((url) => items.find((x) => x.key === url)).filter((x) => x !== undefined);
  }, [library, challenge]);

  return (
    <div className="challenge" style={path && tint(path)}>
      <p className="muted"><Link to="/challenges">Challenges</Link>{path && <> · from <Link to={`/paths/${path.slug}#stage-${stage + 1}`}>{path.title}</Link></>} · {cap(challenge.level)}{solved && <span className="solved">Solved</span>}</p>
      <h1>{challenge.title}</h1>
      <p className="lead">{challenge.brief}</p>
      <div className="bench">
        <section aria-label="Your code">
          <h2>Your job</h2>
          <p><Text>{challenge.task}</Text></p>
          <CodeBox value={code} line={is?.line ?? null} set={write} run={go} touch={prepare} />
          <div className="actions">
            <button className="primary" disabled={!!phase} onClick={go}>{phase ? "Running…" : "Run it"}</button>
            {code !== starter && <button onClick={() => write(starter)}>Start over</button>}
            <span className="muted" role="status">{phase ? PHASES[phase] : code !== starter ? "Your code is saved in this browser" : "Ctrl + Enter also runs it"}</span>
          </div>
          {trouble && <Notice kind="error">{trouble}</Notice>}
          <ErrorText error={progress.error} />
          {is?.error && <Notice kind="error">{is.error}</Notice>}
          {is?.printed && <><h3>What your code printed</h3><pre className="printed" tabIndex={0}>{is.printed}</pre></>}
        </section>
        <section aria-label="What happened">
          {is && is.rounds.length > 0
            ? <Replay key={result.n} rounds={is.rounds} first={Math.min(failed?.round ?? 0, is.rounds.length - 1)} />
            : <div className="replay empty">{path && <PathArt path={path} />}<p>{is ? "The robot didn’t even get to move." : "Run the code and watch what the robot makes of it. What’s in there already doesn’t work, but it fails with style."}</p></div>}
          <h2>{won ? "All goals reached!" : "The robot has to do this"}</h2>
          <ul className="goals">
            {goals.map((goal, i) => {
              const g = is?.goals[i];
              return (
                <li key={goal} className={!is ? undefined : g ? (g.ok ? "ok" : "no") : "open"}>
                  <svg viewBox="0 0 24 24" aria-hidden>{g ? <path d={g.ok ? "M5 13l5 5 9-11" : "M6 6l12 12M18 6L6 18"} /> : <circle cx="12" cy="12" r="8" />}</svg>
                  <span><span className="sr">{g ? (g.ok ? "Reached: " : "Not yet: ") : ""}</span>{goal}{g && <small>{g.said}</small>}{is && !g && <small>We didn’t get this far.</small>}</span>
                </li>
              );
            })}
          </ul>
          {won && <p>{next ? <>Next robot in trouble: <Link to={`/challenges/${next.challenge.slug}`}>{next.challenge.title}</Link></> : <>That was the last one. The robots have run out of problems. <Link to="/gallery">Go and build a real one</Link></>}</p>}
          <h2>Stuck?</h2>
          {challenge.hints.map((hint, i) => <details key={i}><summary>Hint {i + 1}</summary><p><Text>{hint}</Text></p></details>)}
          {helps.length > 0 && <p className="helps">Or look at {helps.map((x, i) => <span key={x.key}>{i > 0 && (i === helps.length - 1 ? " or " : ", ")}<Link to={`/paths/${x.path.slug}#${x.place}`} state={{ play: true }}>{x.tutorial!.title}</Link></span>)}.</p>}
        </section>
      </div>
    </div>
  );
}
