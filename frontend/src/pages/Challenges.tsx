import { Link } from "react-router-dom";
import { challengeKey, challengesOf, useLibrary, useProgress, type Challenge, type Library, type Path } from "../api";
import { PathArt } from "../art";
import { Servo } from "../Servo";
import { Load, cap, plural, useTitle } from "../ui";

export default function Challenges() {
  useTitle("Challenges");
  return <Load query={useLibrary()}>{(library) => <List library={library} />}</Load>;
}

function List({ library }: { library: Library }) {
  const { done } = useProgress();
  const all = challengesOf(library);
  const solved = all.filter((x) => done.has(challengeKey(x.challenge))).length;
  return (
    <>
      <div className="scene">
        <Servo mood={solved === all.length && solved > 0 ? "dance" : solved ? "happy" : "nervous"} size={104} />
        <div>
          <h1>Challenges</h1>
          <p className="lead">
            Small robots with small problems. You write a few lines of Python, the robot takes them literally, and the site checks what happens.
            {solved > 0 && ` You have solved ${solved} of ${all.length}.`}
          </p>
        </div>
      </div>
      <p>There’s nothing to install, no clock and no ranking. Your code runs in your own browser, so the only thing you can crash is a drawing. Try as often as you like.</p>
      <ul className="challenges">
        {all.map(({ challenge, path }) => <li key={challenge.slug}>{path && <PathArt path={path} />}<Summary challenge={challenge} path={path} solved={done.has(challengeKey(challenge))} /></li>)}
      </ul>
      <p>Finished them all, or want something bigger? <Link to="/tutorials?kind=exercise">These exercises</Link> run in full simulators.</p>
    </>
  );
}

function Summary({ challenge, path, solved }: { challenge: Challenge; path?: Path; solved: boolean }) {
  return (
    <div>
      <h2><Link to={`/challenges/${challenge.slug}`}>{challenge.title}</Link></h2>
      <p className="muted">{cap(challenge.level)} · {plural(challenge.goals.length, "goal")}{path && ` · ${path.title}`}{solved && <span className="solved">Solved</span>}</p>
      <p>{challenge.brief}</p>
    </div>
  );
}

/** Below the project of a stage. */
export function ChallengeCard({ challenge, solved }: { challenge: Challenge; solved: boolean }) {
  return (
    <article className="challenge-card">
      <div>
        <h3><span>Challenge</span> {challenge.title}{solved && <span className="solved">Solved</span>}</h3>
        <p>{challenge.brief}</p>
      </div>
      <Link className="button" to={`/challenges/${challenge.slug}`}>{solved ? "Try it again" : "Try it"}<span className="sr">: {challenge.title}</span></Link>
    </article>
  );
}
