import { Link, NavLink, Route, Routes } from "react-router-dom";
import { projectsOf, tutorialsOf, useLibrary, useSentLessons, useSuggestions, useUnanswered, useUpkeep } from "../api";
import { Load, day, plural, useTitle } from "../ui";
import Editor from "./Editor";
import People from "./People";
import Review from "./Review";
import Suggestions from "./Suggestions";
import Unanswered from "./Unanswered";
import Visits from "./Visits";

export default function Manage() {
  useTitle("Manage");
  const waiting = (useSuggestions().data?.length ?? 0) + (useSentLessons().data?.length ?? 0);
  const asked = useUnanswered().data?.length ?? 0;
  return (
    <>
      <nav className="tabs" aria-label="Manage"><NavLink to="/manage" end>Paths</NavLink><NavLink to="/manage/suggestions">Suggestions{waiting > 0 && <span className="badge">{waiting}</span>}</NavLink><NavLink to="/manage/questions">Questions{asked > 0 && <span className="badge">{asked}</span>}</NavLink><NavLink to="/manage/people">People</NavLink><NavLink to="/manage/visits">Visits</NavLink></nav>
      <Routes>
        <Route index element={<PathList />} />
        <Route path="new" element={<Editor />} />
        <Route path="paths/:slug" element={<Editor />} />
        <Route path="suggestions" element={<Suggestions />} />
        <Route path="review/:code" element={<Review />} />
        <Route path="questions" element={<Unanswered />} />
        <Route path="people" element={<People />} />
        <Route path="visits" element={<Visits />} />
      </Routes>
    </>
  );
}

const PathList = () => (
  <Load query={useLibrary()}>
    {({ paths }) => (
      <>
        <div className="heading"><h1>Paths</h1><Link className="button" to="/manage/new">New path</Link></div>
        <p>Open a path to add, reorder or remove tutorials and projects. Changes appear on the site as soon as you save.</p>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Path</th><th className="num">Stages</th><th className="num">Tutorials</th><th className="num">Projects</th></tr></thead>
            <tbody>
              {paths.map((p) => (
                <tr key={p.slug}>
                  <td><Link className="strong" to={`/manage/paths/${p.slug}`}>{p.title}</Link></td>
                  <td className="num">{p.stages.length}</td><td className="num">{tutorialsOf(p).length}</td><td className="num">{projectsOf(p).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Upkeep />
      </>
    )}
  </Load>
);

/** What the site does by itself, so that somebody notices when it stops. */
function Upkeep() {
  const { data } = useUpkeep();
  if (!data) return null;
  const { backup, links } = data;
  return (
    <section>
      <h2>Upkeep</h2>
      <p>{backup ? <>Accounts, progress and posts were last backed up on {day(backup.at)}. {backup.kept === 1 ? "One copy is" : `${backup.kept} copies are`} kept.</> : "No backup yet. The first one is made a minute after the site starts."}</p>
      <p>{links ? <>All links were last opened on {day(links.at)}: {links.working} working, {links.broken} broken. {links.broken > 0 && <Link to="/manage/suggestions">See the broken ones</Link>}</> : "The links have not been checked yet. This happens once a week, while the site is running."}</p>
      {links && links.unsure.length > 0 && (
        <details>
          <summary>{plural(links.unsure.length, "page")} did not let the site check. Open them yourself now and then.</summary>
          <ul>{links.unsure.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a> <span className="muted">{x.why}</span></li>)}</ul>
        </details>
      )}
    </section>
  );
}
