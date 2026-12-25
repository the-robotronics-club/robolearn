import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { challengeKey, favourite, itemsOf, projectKey, useBuilds, useHelped, useLibrary, useProgress, useQuestions, type Build, type Item, type Library, type Path, type Progress, type Project, type Question } from "../api";
import { PathArt, tint } from "../art";
import { Stop, stagesOf } from "../Journey";
import { Questions } from "../Questions";
import { Scene } from "../Servo";
import { SuggestTutorial } from "../Suggest";
import { TutorialRow } from "../Tutorial";
import { ErrorText, Load, PathMeter, plural, useTitle } from "../ui";
import { ChallengeCard } from "./Challenges";
import { count } from "../visits";
import { BuildCover } from "./Gallery";
import { TogetherLine } from "./Together";

export default function PathPage() {
  const { slug } = useParams();
  return (
    <Load query={useLibrary()}>
      {(library) => {
        const path = library.paths.find((p) => p.slug === slug);
        return path ? <Stages path={path} library={library} /> : <Scene mood="lost"><h1>This path leads nowhere</h1><p>Literally: it doesn’t exist. <Link to="/">See the ones that do</Link></p></Scene>;
      }}
    </Load>
  );
}

function Stages({ path, library }: { path: Path; library: Library }) {
  useTitle(path.title);
  const { hash, state, key } = useLocation();
  const here = hash.slice(1);
  const progress = useProgress();
  const { done, error, signedIn, ready } = progress;
  const [playing, play] = useState<string | null>(null);
  const { counts } = useHelped();
  const questions = useQuestions(path.slug).data;
  const builds = useBuilds().data?.builds ?? [];
  // Every tutorial by its address, preferring this path for the ones that appear in several.
  const places = useMemo(() => {
    const all = [path, ...library.paths].flatMap(itemsOf).filter((x) => x.tutorial);
    return new Map(all.reverse().map((x) => [x.key, x]));
  }, [path, library]);

  useEffect(() => {
    if (!here || !ready) return;
    const item = itemsOf(path).find((x) => x.place === here);
    if (state?.play && item?.tutorial) {
      play(item.key);
      count(`open:${item.key}`);
      count(`stage:${path.slug}/${here.split("-")[0]}`, "ever");
    }
    requestAnimationFrame(() => document.getElementById(here)?.scrollIntoView());
  }, [here, key, ready]);

  const stops = stagesOf(path, done);
  const at = useStageInView(stops.length);
  const [listing, setListing] = useState(false);
  useEffect(() => setListing(false), [key]);
  const now = stops[at] as (typeof stops)[number] | undefined;

  return (
    <div className="path" style={tint(path)}>
      <header>
        <div>
          <h1>{path.title}</h1>
          <p className="lead">{path.summary}</p>
          <PathMeter path={path} done={done} />
          {!path.shelf && <TogetherLine path={path} />}
          {!signedIn && done.size > 0 && <p className="muted hint">Your ticks live in this browser only. <Link to="/login">Sign in</Link> and they’ll follow you everywhere, in a nice way.</p>}
        </div>
        <PathArt path={path} />
      </header>
      <aside className={path.shelf ? "shelf-list" : undefined} onKeyDown={(e) => { if (e.key === "Escape") setListing(false); }}>
        <button className={now ? "stage-bar" : "stage-bar top"} aria-expanded={listing} aria-controls="stages" onClick={() => setListing(!listing)}>
          {now && <Stop i={at} n={now.n} of={now.of} />}
          {now
            ? <span><small>{path.shelf ? "Part" : "Stage"} {at + 1} of {stops.length}</small><b>{now.title}</b></span>
            : <span><small>In this {path.shelf ? "list" : "path"}</small><b>{plural(stops.length, path.shelf ? "part" : "stage")}</b></span>}
          <span className="count">{now && `${now.n}/${now.of}`}</span>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M6 9.500l6 6 6-6" /></svg>
        </button>
        <nav id="stages" aria-label="Stages" className={listing ? "open" : undefined}>
          <ol>
            {stops.map((s, i) => (
              <li key={i} className={i === at ? "now" : undefined}>
                <Stop i={i} n={s.n} of={s.of} />
                <Link to={`#stage-${i + 1}`} aria-current={i === at ? "location" : undefined} onClick={() => setListing(false)}>{s.title}</Link>
                <span className={s.n === s.of ? "count good" : "count"}>{s.n}/{s.of}</span>
              </li>
            ))}
          </ol>
        </nav>
      </aside>
      <div>
        <ErrorText error={error} />
        {path.stages.map((s, i) => (
          <section key={i} id={`stage-${i + 1}`} className="stage" onClick={(e) => { if ((e.target as Element).closest("a, button, input")) count(`stage:${path.slug}/${i + 1}`, "ever"); }}>
            <h2>{!path.shelf && <><Stop i={i} n={stops[i].n} of={stops[i].of} /><span className="sr">. </span></>}{s.title}</h2>
            <p>{s.summary}</p>
            <ul className="tutorials">
              {s.tutorials.map((t, j) => (
                <TutorialRow key={t.url} id={`${i + 1}-${j + 1}`} here={here === `${i + 1}-${j + 1}`} t={t} library={library} progress={progress} playing={playing === t.url} play={play} best={t.url === favourite(s.tutorials, counts)} />
              ))}
            </ul>
            {s.project && <ProjectCard id={`${i + 1}-project`} project={s.project} tick={projectKey(path, s.project)} progress={progress} places={places}
              questions={questions?.[projectKey(path, s.project)] ?? []} builds={builds.filter((b) => b.project === projectKey(path, s.project!))} />}
            {library.challenges.filter((c) => c.slug === s.challenge).map((c) => <ChallengeCard key={c.slug} challenge={c} solved={done.has(challengeKey(c))} />)}
          </section>
        ))}
        <SuggestTutorial path={path} />
      </div>
    </div>
  );
}

/** The stage being read: the last one whose heading has passed the top third of the screen, or -1 above the first. */
function useStageInView(count: number): number {
  const [at, setAt] = useState(-1);
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      let now = -1;
      for (let i = 0; i < count; i++) {
        const top = document.getElementById(`stage-${i + 1}`)?.getBoundingClientRect().top;
        if (top !== undefined && top < innerHeight / 3) now = i;
      }
      setAt(now);
    };
    const later = () => { frame ||= requestAnimationFrame(look); };
    look();
    addEventListener("scroll", later, { passive: true });
    addEventListener("resize", later);
    return () => { cancelAnimationFrame(frame); removeEventListener("scroll", later); removeEventListener("resize", later); };
  }, [count]);
  return at;
}

function ProjectCard({ id, project, tick, progress, places, questions, builds }: {
  id: string; project: Project; tick: string; progress: Progress; places: Map<string, Item>; questions: Question[]; builds: Build[];
}) {
  const done = progress.done.has(tick);
  const helps = project.helps.map((url) => places.get(url)).filter((x) => x !== undefined);
  return (
    <article id={id} className={done ? "project done" : "project"}>
      <div className="project-head">
        <h3><span>Project</span> {project.title}</h3>
        <label className="tick">
          <input type="checkbox" checked={done} onChange={(e) => progress.toggle(tick, e.target.checked)} />
          <span>Built it<span className="sr">: {project.title}</span></span>
        </label>
      </div>
      <p>{project.brief}</p>
      <h4>You may celebrate when</h4>
      <ul>{project.goals.map((g) => <li key={g}>{g}</li>)}</ul>
      {project.tip && <p><strong>Tip:</strong> {project.tip}</p>}
      {helps.length > 0 && (
        <p className="helps">
          <strong>Forgot something? Look back at:</strong> {helps.map((x, i) => <span key={x.key}>{i > 0 && ", "}<Link to={`/paths/${x.path.slug}#${x.place}`}>{x.tutorial!.title}</Link></span>)}
        </p>
      )}
      {project.tools.length > 0 && <p className="facts">Uses {project.tools.join(", ")}</p>}
      {builds.length > 0 && (
        <>
          <h4>Built by members</h4>
          <ul className="built">
            {builds.slice(0, 4).map((b) => <li key={b.id}><a href={b.url} target="_blank" rel="noopener noreferrer nofollow ugc"><BuildCover b={b} />{b.title} <span className="muted">by {b.by}</span></a></li>)}
          </ul>
        </>
      )}
      <p><Link to={`/gallery?for=${encodeURIComponent(tick)}`}>{done ? "You built it! Go and show off in the gallery" : "Built it? Come and show off in the gallery"}</Link></p>
      <Questions project={tick} title={project.title} questions={questions} />
    </article>
  );
}
