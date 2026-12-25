import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { favourite, itemsOf, projectKey, useBuilds, useHelped, useLibrary, useProgress, useQuestions, type Build, type Item, type Library, type Path, type Progress, type Project, type Question } from "../api";
import { Questions } from "../Questions";
import { SuggestTutorial } from "../Suggest";
import { TutorialRow } from "../Tutorial";
import { ErrorText, Load, PathMeter, useTitle } from "../ui";
import { BuildCover } from "./Gallery";

export default function PathPage() {
  const { slug } = useParams();
  return (
    <Load query={useLibrary()}>
      {(library) => {
        const path = library.paths.find((p) => p.slug === slug);
        return path ? <Stages path={path} library={library} /> : <><h1>This path leads nowhere</h1><p>Literally: it doesn’t exist. <Link to="/">See the ones that do</Link></p></>;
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
    if (state?.play && item?.tutorial) play(item.key);
    requestAnimationFrame(() => document.getElementById(here)?.scrollIntoView());
  }, [here, key, ready]);

  return (
    <div className="path">
      <aside>
        <nav aria-label="Stages">
          <ol>
            {path.stages.map((s, i) => {
              const keys = [...s.tutorials.map((t) => t.url), ...(s.project ? [projectKey(path, s.project)] : [])];
              const finished = keys.filter((k) => done.has(k)).length;
              return (
                <li key={i}>
                  <Link to={`#stage-${i + 1}`}>{s.title}</Link>
                  <span className={finished === keys.length ? "count good" : "count"}>{finished}/{keys.length}</span>
                </li>
              );
            })}
          </ol>
        </nav>
      </aside>
      <div>
        <h1>{path.title}</h1>
        <p className="lead">{path.summary}</p>
        <PathMeter path={path} done={done} />
        {!signedIn && done.size > 0 && <p className="muted hint">Your ticks live in this browser only. <Link to="/login">Sign in</Link> and they’ll follow you everywhere, in a nice way.</p>}
        <ErrorText error={error} />
        {path.stages.map((s, i) => (
          <section key={i} id={`stage-${i + 1}`} className="stage">
            <h2>{!path.shelf && `${i + 1}. `}{s.title}</h2>
            <p>{s.summary}</p>
            <ul className="tutorials">
              {s.tutorials.map((t, j) => (
                <TutorialRow key={t.url} id={`${i + 1}-${j + 1}`} here={here === `${i + 1}-${j + 1}`} t={t} library={library} progress={progress} playing={playing === t.url} play={play} best={t.url === favourite(s.tutorials, counts)} />
              ))}
            </ul>
            {s.project && <ProjectCard id={`${i + 1}-project`} project={s.project} tick={projectKey(path, s.project)} progress={progress} places={places}
              questions={questions?.[projectKey(path, s.project)] ?? []} builds={builds.filter((b) => b.project === projectKey(path, s.project!))} />}
          </section>
        ))}
        <SuggestTutorial path={path} />
      </div>
    </div>
  );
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
