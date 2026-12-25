import { Link } from "react-router-dom";
import { itemsOf, nextUp, type Library, type Path } from "./api";
import { tint } from "./art";
import { PathMeter } from "./ui";

/** How much of each stage is finished. */
export const stagesOf = (path: Path, done: Set<string>) =>
  path.stages.map((s, i) => {
    const keys = itemsOf(path).filter((x) => x.place.startsWith(`${i + 1}-`)).map((x) => x.key);
    return { title: s.title, of: keys.length, n: keys.filter((k) => done.has(k)).length };
  });

/** The number of a stage, filled in as it gets finished. */
export function Stop({ i, n, of }: { i: number; n: number; of: number }) {
  const all = of > 0 && n === of;
  return (
    <span className={all ? "stop all" : "stop"} style={{ "--part": of ? n / of : 0 } as React.CSSProperties}>
      {all ? <svg viewBox="0 0 24 24" aria-hidden><path d="M6 12.500l4 4 8-9" /></svg> : <span>{i + 1}</span>}
    </span>
  );
}

const HIGH = 58, LOW = 84;
const at = (i: number) => (i % 2 ? HIGH : LOW);

/** A path drawn as a winding road, with a stop for every stage and a rover where you are. */
export function Journey({ path, library, list }: { path: Path; library: Library; list: string[] }) {
  const done = new Set(list);
  const stops = stagesOf(path, done);
  const next = nextUp(library, path, list);
  const here = next ? Number(next.place.split("-")[0]) - 1 : stops.length - 1;
  // One piece of road for each stage, coloured once that stage is finished.
  const road = (i: number) => `M${i * 10 + 5} ${at(i)} C${i * 10 + 10} ${at(i)} ${i * 10 + 10} ${at(i + 1)} ${i * 10 + 15} ${at(i + 1)}`;
  const left = (i: number) => `${((i + 0.5) / stops.length) * 100}%`;
  return (
    <li className="journey" style={tint(path)}>
      <div className="journey-head"><h3><Link to={`/paths/${path.slug}`}>{path.title}</Link></h3><PathMeter path={path} done={done} bare /></div>
      <div className="road">
        <svg viewBox={`0 0 ${stops.length * 10} 108`} preserveAspectRatio="none" aria-hidden>{stops.slice(0, -1).map((s, i) => <path key={i} className={s.n === s.of ? "travelled" : undefined} d={road(i)} />)}</svg>
        <Rover left={left(here)} top={at(here)} />
        {here < stops.length - 1 && <svg className="flag" viewBox="0 0 24 30" style={{ left: left(stops.length - 1), top: at(stops.length - 1) }} aria-hidden><path d="M6 29V3" /><path className="cloth" d="M6 3h15l-4 5.500 4 5.500H6z" /></svg>}
        <ol>
          {stops.map((s, i) => (
            <li key={i} style={{ left: left(i), top: at(i) }}>
              <Link to={`/paths/${path.slug}#stage-${i + 1}`} aria-label={`Stage ${i + 1}: ${s.title}, ${s.n} of ${s.of} finished`} aria-current={i === here ? "step" : undefined}>
                <Stop i={i} n={s.n} of={s.of} /><span className="tip" aria-hidden>{s.title}<small>{s.n} of {s.of}</small></span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      <p>{next
        ? <><span className="muted">Next stop:</span> <Link to={`/paths/${path.slug}#${next.place}`} state={{ play: true }}>{next.project ? `Project: ${next.project.title}` : next.tutorial!.title}</Link></>
        : <strong>You have arrived. Please don’t leave your belongings on the rover.</strong>}</p>
    </li>
  );
}

const Rover = ({ left, top }: { left: string; top: number }) => (
  <svg className="rover" viewBox="0 0 40 34" style={{ left, top }} aria-hidden>
    <path className="body" d="M26 14V9" /><rect className="shell" x="3" y="13" width="32" height="12" rx="4" /><rect className="shell" x="19" y="1" width="18" height="11" rx="5.500" />
    <circle className="eye" cx="30" cy="6.500" r="3" /><circle className="wheel" cx="11" cy="26" r="6" /><circle className="wheel" cx="27" cy="26" r="6" />
  </svg>
);
