import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, itemsOf, useAction, useBuilds, useLibrary, useMe, type Build, type Item, type Library } from "../api";
import { Scene } from "../Servo";
import { ErrorText, Load, Notice, day, useTitle } from "../ui";

export default function Gallery() {
  useTitle("Project gallery");
  const [query] = useSearchParams();
  const [adding, setAdding] = useState(query.has("for"));
  const [added, setAdded] = useState("");
  const user = useMe().data;
  const library = useLibrary().data;
  const builds = useBuilds();
  const back = { back: "/gallery" + (query.size ? `?${query}` : ""), why: "Sign in to add something you built, so we know whom to applaud." };
  return (
    <>
      <div className="heading">
        <h1>Project gallery</h1>
        {!adding && (user ? <button className="primary" onClick={() => { setAdding(true); setAdded(""); }}>Add your project</button> : <Link className="button primary" to="/login" state={back}>Add your project</Link>)}
      </div>
      <p className="lead">Things that you and other members have built, against all odds. Open one to see how it was made.</p>
      {added && <Notice>“{added}” is in the gallery. Take a bow.</Notice>}
      {adding && (user && library && builds.data
        ? <AddBuild library={library} sites={builds.data.sites} start={query.get("for") ?? ""} close={(title) => { setAdding(false); setAdded(title ?? ""); }} />
        : user === null && <Notice><Link to="/login" state={back}>Sign in</Link> to add something you built.</Notice>)}
      <Load query={builds}>
        {({ builds }) => builds.length
          ? <ul className="builds">{builds.map((b) => <BuildCard key={b.id} b={b} library={library} />)}</ul>
          : <Scene mood="wave"><p>Nothing here yet. Be the first, and you can bring it up at every club meeting for ever.</p></Scene>}
      </Load>
    </>
  );
}

const projects = (library: Library): Item[] => library.paths.flatMap(itemsOf).filter((x) => x.project);

function AddBuild({ library, sites, start, close }: { library: Library; sites: string[]; start: string; close: (title?: string) => void }) {
  const [form, setForm] = useState({ url: "", title: "", project: projects(library).some((x) => x.key === start) ? start : "", note: "" });
  const send = useAction(() => api<Build>("/builds", { json: form }), (b) => close(b.title));
  const field = (name: keyof typeof form) => ({ value: form[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) });
  return (
    <form className="panel add-build" onSubmit={(e: FormEvent) => { e.preventDefault(); send.mutate(undefined); }}>
      <h2>Add your project</h2>
      <label className="field">Link to its page
        <input {...field("url")} type="url" required autoFocus maxLength={500} placeholder="https://www.instructables.com/… or https://github.com/…" />
        <small>From {sites.slice(0, -1).join(", ")} or {sites.at(-1)}. The title and picture come from that page when the site allows it.</small>
      </label>
      <label className="field">Title (optional)<input {...field("title")} maxLength={200} placeholder="Leave empty to use the title of the page" /></label>
      <label className="field">Is it one of the projects here?
        <select {...field("project")}>
          <option value="">No, my own idea</option>
          {library.paths.filter((p) => p.stages.some((s) => s.project)).map((p) => (
            <optgroup key={p.slug} label={p.title}>{itemsOf(p).filter((x) => x.project).map((x) => <option key={x.key} value={x.key}>{x.project!.title}</option>)}</optgroup>
          ))}
        </select>
      </label>
      <label className="field">Brag about it a little (optional)<textarea {...field("note")} rows={2} maxLength={300} /></label>
      <ErrorText error={send.error} />
      <div className="actions"><button className="primary" disabled={send.isPending}>{send.isPending ? "Reading the page…" : "Add it"}</button><button type="button" className="link" onClick={() => close()}>Cancel</button></div>
    </form>
  );
}

/** The picture from the page, or a plain tile with the name of the site. */
export function BuildCover({ b }: { b: Build }) {
  const [failed, setFailed] = useState(false);
  if (!b.image || failed) return <span className="cover tile"><span>{b.site}</span></span>;
  return <span className="cover"><img src={b.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} /></span>;
}

function BuildCard({ b, library }: { b: Build; library?: Library }) {
  const user = useMe().data;
  const remove = useAction(() => api(`/builds/${b.id}`, { method: "DELETE" }));
  const project = library && projects(library).find((x) => x.key === b.project);
  const staff = user && user.role !== "student";
  return (
    <li>
      <a href={b.url} target="_blank" rel="noopener noreferrer nofollow ugc" tabIndex={-1} aria-hidden><BuildCover b={b} /></a>
      <h3><a href={b.url} target="_blank" rel="noopener noreferrer nofollow ugc">{b.title} <span className="out" aria-hidden>↗</span></a></h3>
      <p className="facts">{b.site}{b.author && ` · by ${b.author}`}</p>
      {b.note && <p>{b.note}</p>}
      {project && <p className="facts">Built for <Link to={`/paths/${project.path.slug}#${project.place}`}>{project.project!.title}</Link></p>}
      <p className="facts">
        Shared by {b.by}, {day(b.at)}
        {(b.mine || staff) && <button className="link" disabled={remove.isPending} onClick={() => confirm(`Remove “${b.title}” from the gallery?`) && remove.mutate(undefined)}>Remove<span className="sr">: {b.title}</span></button>}
      </p>
      <ErrorText error={remove.error} />
    </li>
  );
}
