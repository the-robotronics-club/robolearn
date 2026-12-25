import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, tutorialsOf, useAction, useLibrary, useSentLessons, useSuggestions, type ApiError, type Library, type Suggestion, type Tutorial } from "../api";
import { ErrorText, Load, day, plural } from "../ui";
import { isYouTube } from "./Editor";

export default function Suggestions() {
  const library = useLibrary();
  return (
    <>
      <h1>Suggestions</h1>
      <Load query={library}>
        {(shown) => (
          <Load query={useSuggestions()}>
            {(all) => {
              const tutorials = all.filter((s) => s.kind === "tutorial"), problems = all.filter((s) => s.kind === "problem");
              return (
                <>
                  <Written />
                  <h2>Links to add</h2>
                  {tutorials.length ? <ul className="tutorials">{tutorials.map((s) => <New key={s.url} s={s} library={shown} />)}</ul> : <p className="muted">None at the moment. Anyone can send one from the end of a path or of All tutorials.</p>}
                  <h2>Problems</h2>
                  {problems.length ? <ul className="tutorials">{problems.map((s) => <Problem key={s.url} s={s} library={shown} />)}</ul> : <p className="muted">None at the moment. Anyone can report one with “Problem?” beside a tutorial.</p>}
                </>
              );
            }}
          </Load>
        )}
      </Load>
    </>
  );
}

/** Tutorials that members wrote themselves. They are read on a page of their own. */
function Written() {
  return (
    <>
      <h2>Written by members</h2>
      <Load query={useSentLessons()}>
        {(sent) => sent.length ? (
          <ul className="tutorials">
            {sent.map((x) => (
              <li key={x.code} className="tutorial">
                <h3><Link to={`/manage/review/${x.code}`}>{x.title}</Link></h3>
                <p>{x.note}</p>
                <p className="facts">{x.by}, {day(x.at)}{x.live && ", a new version of one that is on the site"}</p>
                <div className="actions"><Link className="button" to={`/manage/review/${x.code}`}>Read it</Link></div>
              </li>
            ))}
          </ul>
        ) : <p className="muted">None at the moment. Any member can write one, and it appears here before anyone else sees it.</p>}
      </Load>
    </>
  );
}

function Messages({ s }: { s: Suggestion }) {
  const silent = s.messages.filter((m) => !m.note).length;
  return (
    <ul className="messages">
      {s.messages.filter((m) => m.note).map((m, i) => <li key={i}>“{m.note}” <span className="muted">{m.by ?? "A visitor"}, {day(m.at)}</span></li>)}
      {silent > 0 && <li className="muted">{silent === s.messages.length ? `Sent by ${plural(silent, "person").replace("persons", "people")}` : `and ${silent} more`} without a note, last on {day(s.messages[0].at)}</li>}
    </ul>
  );
}

function Dismiss({ s }: { s: Suggestion }) {
  const action = useAction(() => api("/manage/suggestions/dismiss", { json: { kind: s.kind, url: s.url } }));
  return <><button disabled={action.isPending} onClick={() => action.mutate(undefined)}>Dismiss</button><ErrorText error={action.error} /></>;
}

function New({ s, library }: { s: Suggestion; library: Library }) {
  const navigate = useNavigate();
  const [slug, setSlug] = useState(s.path || library.paths[0]?.slug || "");
  const [stage, setStage] = useState(0);
  const about = useQuery<Partial<Tutorial>, ApiError>({
    queryKey: ["lookup", s.url], queryFn: () => api(`/manage/lookup?url=${encodeURIComponent(s.url)}`), enabled: isYouTube(s.url), staleTime: Infinity, retry: false,
  });
  const stages = library.paths.find((p) => p.slug === slug)?.stages ?? [];
  return (
    <li className="tutorial">
      <h3><a className="name" href={s.url} target="_blank" rel="noopener noreferrer">{about.data?.title ?? s.url} ↗</a></h3>
      {about.data && <p className="facts">{[about.data.source, about.data.length].filter(Boolean).join(" · ")}</p>}
      {about.error && <p className="facts">{about.error.message}</p>}
      <Messages s={s} />
      <div className="actions">
        <select aria-label="Path" value={slug} onChange={(e) => { setSlug(e.target.value); setStage(0); }}>
          {library.paths.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}
        </select>
        <select aria-label="Stage" value={stage} onChange={(e) => setStage(Number(e.target.value))}>
          {stages.map((x, i) => <option key={i} value={i}>{x.title}</option>)}
        </select>
        <button className="primary" disabled={!stages.length} onClick={() => navigate(`/manage/paths/${slug}`, { state: { add: { url: s.url, stage } } })}>Add</button>
        <Dismiss s={s} />
      </div>
    </li>
  );
}

function Problem({ s, library }: { s: Suggestion; library: Library }) {
  const paths = library.paths.filter((p) => tutorialsOf(p).some((t) => t.url === s.url));
  const t = tutorialsOf(paths[0] ?? { stages: [] }).find((x) => x.url === s.url);
  return (
    <li className="tutorial">
      <h3><a className="name" href={s.url} target="_blank" rel="noopener noreferrer">{t?.title ?? s.url} ↗</a></h3>
      <p className="facts">{t?.source}</p>
      <Messages s={s} />
      <div className="actions">
        {paths.map((p) => <Link key={p.slug} className="button" to={`/manage/paths/${p.slug}`} state={{ find: s.url }}>Edit it in {p.title}</Link>)}
        <Dismiss s={s} />
      </div>
    </li>
  );
}
