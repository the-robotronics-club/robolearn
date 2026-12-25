import { Link, NavLink, Route, Routes } from "react-router-dom";
import { projectsOf, tutorialsOf, useLibrary, useSuggestions } from "../api";
import { Load, useTitle } from "../ui";
import Editor from "./Editor";
import People from "./People";
import Suggestions from "./Suggestions";

export default function Manage() {
  useTitle("Manage");
  const waiting = useSuggestions().data?.length ?? 0;
  return (
    <>
      <nav className="tabs" aria-label="Manage"><NavLink to="/manage" end>Paths</NavLink><NavLink to="/manage/suggestions">Suggestions{waiting > 0 && <span className="badge">{waiting}</span>}</NavLink><NavLink to="/manage/people">People</NavLink></nav>
      <Routes>
        <Route index element={<PathList />} />
        <Route path="new" element={<Editor />} />
        <Route path="paths/:slug" element={<Editor />} />
        <Route path="suggestions" element={<Suggestions />} />
        <Route path="people" element={<People />} />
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
      </>
    )}
  </Load>
);
