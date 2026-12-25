import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, isOurs, itemsOf, useAction, useHelped, useLesson, useLibrary, useMe, useProgress, useQuestions, type Item, type Lesson } from "../api";
import { tint } from "../art";
import { Steps, lessonFacts } from "../Lesson";
import { Questions } from "../Questions";
import { Scene } from "../Servo";
import { ReportProblem } from "../Suggest";
import { HelpedButton } from "../Tutorial";
import { ErrorText, Load, day, useTitle } from "../ui";

/** A tutorial that a member wrote. */
export default function ReadLesson() {
  const { code = "" } = useParams();
  const lesson = useLesson(code);
  const library = useLibrary();
  if (lesson.error?.status === 404) {
    return <Scene mood="lost"><h1>This tutorial isn’t here</h1><p>It may have been taken down, or its author is still arguing with step 3. <Link to="/tutorials">See all the others</Link></p></Scene>;
  }
  return (
    <Load query={lesson}>
      {(x) => <Load query={library}>{({ paths }) => <Article x={x} places={paths.flatMap(itemsOf).filter((i) => i.tutorial && isOurs(i.tutorial) && i.key === `/tutorials/${code}`)} />}</Load>}
    </Load>
  );
}

function Article({ x, places }: { x: Lesson; places: Item[] }) {
  useTitle(x.text.title);
  const staff = (useMe().data?.role ?? "student") !== "student";
  const place = places[0] as Item | undefined;
  return (
    <article className="lesson" style={place && tint(place.path)}>
      <header>
        {places.map((p) => {
          const stage = Number(p.place.split("-")[0]);
          return <p key={p.path.slug} className="muted"><Link to={`/paths/${p.path.slug}#${p.place}`}>{p.path.title}</Link>, stage {stage}: {p.path.stages[stage - 1].title}</p>;
        })}
        <h1>{x.text.title}</h1>
        <p className="lead">{x.text.note}</p>
        <p className="muted">{lessonFacts(x.text, x.by)}</p>
        {x.mine && <p>You wrote this, and it shows. <Link to={`/write/${x.code}`}>Change it</Link>{!place && ". It’s in no path at the moment, so people only find it through its link."}</p>}
      </header>
      <Steps text={x.text} />
      {place && <End place={place} />}
      <p className="muted">Published {day(x.at)}. Members write these, and an instructor has read this one. If something looks wrong, trust your eyes and ask.</p>
      {staff && <TakeDown x={x} />}
    </article>
  );
}

function End({ place: { path, tutorial: t, key } }: { place: Item }) {
  const progress = useProgress();
  const helped = useHelped();
  const [reporting, setReporting] = useState(false);
  const done = progress.done.has(key);
  const questions = useQuestions(path.slug).data?.[key] ?? [];
  return (
    <section className={done ? "ending done" : "ending"}>
      <h2>{done ? "Done, and still in one piece" : "Did it work?"}</h2>
      <div className="marks">
        <label className="tick"><input type="checkbox" checked={done} onChange={(e) => progress.toggle(key, e.target.checked)} /><span>Finished</span></label>
        <HelpedButton t={t!} helped={helped} />
        <button className="link" aria-expanded={reporting} onClick={() => setReporting(!reporting)}>Problem?<span className="sr"> Report one with this tutorial</span></button>
      </div>
      <ErrorText error={progress.error ?? helped.error} />
      {reporting && <ReportProblem t={t!} close={() => setReporting(false)} />}
      <Questions project={key} title={t!.title} questions={questions} />
      <p><Link to={`/paths/${path.slug}`}>On with {path.title}</Link></p>
    </section>
  );
}

function TakeDown({ x }: { x: Lesson }) {
  const [remark, setRemark] = useState("");
  const send = useAction(() => api(`/manage/lessons/${x.code}/take-down`, { json: { version: x.version, remark } }));
  return (
    <details>
      <summary>Take it off the site</summary>
      <form onSubmit={(e) => { e.preventDefault(); send.mutate(undefined); }}>
        <label className="field">Tell {x.mine ? "yourself" : x.by} why<textarea required rows={2} minLength={3} maxLength={1000} value={remark} onChange={(e) => setRemark(e.target.value)} /><small>They keep the text, and can improve it and send it again.</small></label>
        <ErrorText error={send.error} />
        <button className="danger" disabled={send.isPending}>Take it off the site</button>
      </form>
    </details>
  );
}
