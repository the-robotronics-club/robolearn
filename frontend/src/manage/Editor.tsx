import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ApiError, api, useAction, useLibrary, type Path, type Project, type Stage, type Tutorial } from "../api";
import { COSTS, ErrorText, KINDS, Load, Notice, cap } from "../ui";

export default function Editor() {
  const { slug } = useParams();
  return (
    <Load query={useLibrary()}>
      {({ paths, challenges }) => {
        const path = slug ? paths.find((p) => p.slug === slug) : { slug: "", title: "", summary: "", position: paths.filter((p) => !p.shelf).length, shelf: false, stages: [] };
        return path ? <Form key={slug ?? "new"} start={path} isNew={!slug} challenges={Object.fromEntries([["", "None"], ...challenges.map((c) => [c.slug, c.title])])} /> : <p>There is no such path. <Link to="/manage">See all paths</Link></p>;
      }}
    </Load>
  );
}

export const isYouTube = (url: string) => /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(url);

/** A new entry for a link. YouTube fills in the details, anything else is typed in. */
const blank = (url: string): Tutorial => ({ title: "", url, source: "", kind: "guide", level: "beginner", length: "", cost: "free", tools: [], cover: "", note: "" });
const fromLink = async (url: string): Promise<Tutorial> =>
  isYouTube(url) ? { ...blank(url), ...(await api<Partial<Tutorial>>(`/manage/lookup?url=${encodeURIComponent(url)}`)) } : blank(url);

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
const swap = <T,>(list: T[], i: number, j: number) => list.map((x, k) => (k === i ? list[j] : k === j ? list[i] : x));

function Form({ start, isNew, challenges }: { start: Path; isNew: boolean; challenges: Record<string, string> }) {
  const navigate = useNavigate();
  // Suggestions sends people here with a link to add, or with one to look at.
  const state: { saved?: boolean; find?: string; add?: { url: string; stage: number } } = useLocation().state ?? {};
  const justSaved = state.saved === true;
  const [focus, setFocus] = useState(state.find);
  const adding = useRef(false);
  const [path, setPath] = useState(start);
  const [touched, setTouched] = useState(false);
  const patch = (change: Partial<Path>) => { setTouched(true); setPath((p) => ({ ...p, ...change })); };
  const setStage = (i: number, change: Partial<Stage>) => patch({ stages: path.stages.map((s, j) => (i === j ? { ...s, ...change } : s)) });
  useEffect(() => {
    const add = state.add;
    if (!add || adding.current) return;
    adding.current = true;
    const put = (t: Tutorial) => {
      setTouched(true);
      setPath((p) => ({ ...p, stages: p.stages.map((s, i) => (i === add.stage && !s.tutorials.some((x) => x.url === t.url) ? { ...s, tutorials: [...s.tutorials, t] } : s)) }));
      setFocus(t.url);
    };
    // When YouTube cannot be asked, the details are typed in.
    fromLink(add.url).catch(() => blank(add.url)).then(put);
  }, []);
  const save = useAction(() => (isNew ? api("/manage/paths", { json: path }) : api(`/manage/paths/${path.slug}`, { method: "PUT", json: path })), () => {
    setTouched(false);
    navigate(`/manage/paths/${path.slug}`, { replace: true, state: { saved: true } });
  });
  const remove = useAction(() => api(`/manage/paths/${path.slug}`, { method: "DELETE" }), () => navigate("/manage"));
  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
      <h1>{isNew ? "New path" : path.title || "Untitled path"}</h1>
      <div className="row">
        <Field label="Title" value={path.title} required maxLength={80} set={(title) => patch({ title, ...(isNew ? { slug: slugify(title) } : {}) })} />
        <label className="field small">Place in the list<input type="number" min={1} value={path.position + 1} onChange={(e) => patch({ position: Math.max(0, Number(e.target.value) - 1) })} /></label>
      </div>
      <Field label="Summary" value={path.summary} area maxLength={300} set={(summary) => patch({ summary })} />
      {path.stages.map((s, i) => (
        <fieldset key={i}>
          <legend>Stage {i + 1}</legend>
          <div className="row">
            <Field label="Title" value={s.title} required maxLength={100} set={(title) => setStage(i, { title })} />
            <Moves what={`stage ${i + 1}`} i={i} n={path.stages.length} move={(j) => patch({ stages: swap(path.stages, i, j) })}
              remove={() => (s.tutorials.length === 0 || confirm(`Remove “${s.title}” and its ${s.tutorials.length} tutorials?`)) && patch({ stages: path.stages.filter((_, k) => k !== i) })} />
          </div>
          <Field label="Summary" value={s.summary} maxLength={300} set={(summary) => setStage(i, { summary })} />
          {s.tutorials.map((t, k) => (
            <TutorialFields key={`${k}-${t.url}`} t={t} focus={t.url === focus} set={(change) => setStage(i, { tutorials: s.tutorials.map((x, m) => (m === k ? { ...x, ...change } : x)) })}>
              <Moves what={t.title} i={k} n={s.tutorials.length} move={(j) => setStage(i, { tutorials: swap(s.tutorials, k, j) })}
                remove={() => setStage(i, { tutorials: s.tutorials.filter((_, m) => m !== k) })} />
            </TutorialFields>
          ))}
          <AddTutorial add={(t) => setStage(i, { tutorials: [...s.tutorials, t] })} taken={s.tutorials.map((t) => t.url)} />
          <ProjectFields project={s.project} set={(project) => setStage(i, { project })} stage={s} />
          {!path.shelf && <Choice label="Challenge" value={s.challenge} set={(challenge) => setStage(i, { challenge })} options={challenges} />}
        </fieldset>
      ))}
      <button type="button" onClick={() => patch({ stages: [...path.stages, { title: "", summary: "", tutorials: [], project: null, challenge: "" }] })}>Add stage</button>
      <div className="save-bar">
        <ErrorText error={save.error ?? remove.error} />
        {justSaved && !touched && !save.error && <Notice>Saved. <Link to={`/paths/${path.slug}`}>See it on the site</Link></Notice>}
        <div className="actions">
          <button className="primary" disabled={save.isPending}>Save path</button>
          <Link to="/manage">{touched ? "Leave without saving" : "Back to all paths"}</Link>
          {!isNew && <button type="button" className="danger" onClick={() => confirm(`Delete the path “${path.title}”? This deletes its file, content/paths/${path.slug}.yaml.`) && remove.mutate(undefined)}>Delete path</button>}
        </div>
      </div>
    </form>
  );
}

function Moves({ what, i, n, move, remove }: { what: string; i: number; n: number; move: (to: number) => void; remove: () => void }) {
  return (
    <span className="moves">
      <button type="button" className="ghost" disabled={i === 0} aria-label={`Move ${what} up`} onClick={() => move(i - 1)}>↑</button>
      <button type="button" className="ghost" disabled={i === n - 1} aria-label={`Move ${what} down`} onClick={() => move(i + 1)}>↓</button>
      <button type="button" className="ghost" aria-label={`Remove ${what}`} onClick={remove}>✕</button>
    </span>
  );
}

/** One line of text per item. Keeps what is typed, blank lines included, until it is saved. */
function Lines({ label, value, set, hint, required }: { label: string; value: string[]; set: (v: string[]) => void; hint: string; required?: boolean }) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <label className="field">{label}
      <textarea rows={Math.max(3, value.length)} value={text} required={required}
        onChange={(e) => { setText(e.target.value); set(e.target.value.split("\n").map((x) => x.trim()).filter(Boolean)); }} />
      <small>{hint}</small>
    </label>
  );
}

function ProjectFields({ project, set, stage }: { project: Project | null; set: (p: Project | null) => void; stage: Stage }) {
  const [open, setOpen] = useState(false);
  // Ticks are stored under the slug, so it only follows the title until the project is first saved.
  const [fresh, setFresh] = useState(false);
  const [tools, setTools] = useState(project?.tools.join(", ") ?? "");
  if (!project) {
    return (
      <div className="entry">
        <button type="button" onClick={() => { set({ slug: "", title: "", brief: "", goals: [], tip: "", tools: [], helps: stage.tutorials.slice(0, 3).map((t) => t.url) }); setFresh(true); setOpen(true); setTools(""); }}>Add a project</button>
      </div>
    );
  }
  const patch = (change: Partial<Project>) => set({ ...project, ...change });
  return (
    <div className="entry">
      <div className="entry-head">
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}><span aria-hidden>{open ? "▾" : "▸"}</span> Project: {project.title || "untitled"}</button>
        <button type="button" className="ghost" aria-label="Remove the project" onClick={() => confirm(`Remove the project “${project.title}”?`) && set(null)}>✕</button>
      </div>
      {open && (
        <>
          <Field label="Title" value={project.title} required maxLength={100} set={(title) => patch({ title, ...(fresh ? { slug: slugify(title) } : {}) })} />
          <Field label="What to build" value={project.brief} area required maxLength={500} set={(brief) => patch({ brief })} />
          <Lines label="It works when" value={project.goals} set={(goals) => patch({ goals })} required hint="One result per line that learners can check for themselves. Up to six." />
          <Field label="Tip" value={project.tip} area maxLength={400} set={(tip) => patch({ tip })} />
          <Field label="Uses" value={tools} set={(v) => { setTools(v); patch({ tools: v.split(",").map((x) => x.trim()).filter(Boolean) }); }} hint="Tools, separated by commas: Webots, Python" />
          <Lines label="Tutorials that help" value={project.helps} set={(helps) => patch({ helps })} hint="One link per line. They can come from any path, as long as the tutorial is listed there." />
        </>
      )}
    </div>
  );
}

function TutorialFields({ t, set, focus, children }: { t: Tutorial; set: (change: Partial<Tutorial>) => void; focus: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!t.note || focus);
  const entry = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) { setOpen(true); entry.current?.scrollIntoView({ block: "center" }); }
  }, [focus]);
  const [tools, setTools] = useState(t.tools.join(", "));
  return (
    <div className={focus ? "entry focus" : "entry"} ref={entry}>
      <div className="entry-head">
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}><span aria-hidden>{open ? "▾" : "▸"}</span> {t.title || t.url}</button>
        {children}
      </div>
      {open && (
        <>
          <div className="row">
            <Field label="Title" value={t.title} required maxLength={160} set={(title) => set({ title })} />
            <Field label="Made by" value={t.source} required maxLength={60} set={(source) => set({ source })} />
          </div>
          <Field label="Why it is worth doing" value={t.note} maxLength={300} set={(note) => set({ note })} hint="One sentence. Learners see it under the title." />
          <div className="row">
            <Choice label="Type" value={t.kind} set={(kind) => set({ kind })} options={KINDS} />
            <Choice label="Level" value={t.level} set={(level) => set({ level })} options={{ beginner: cap("beginner"), intermediate: cap("intermediate"), advanced: cap("advanced") }} />
            <Choice label="Cost" value={t.cost} set={(cost) => set({ cost })} options={COSTS} />
            <Field label="Length" value={t.length} maxLength={40} set={(length) => set({ length })} hint="Such as 12 min" />
          </div>
          <Field label="Uses" value={tools} set={(v) => { setTools(v); set({ tools: v.split(",").map((x) => x.trim()).filter(Boolean) }); }} hint="Tools, separated by commas: Webots, Python" />
          {t.kind === "book" && (
            <Field label="ISBN" value={t.cover.replace("isbn:", "")} maxLength={20} hint="Optional. The 13 digits on the back, for the picture of the cover."
              set={(v) => { const digits = v.replace(/\D/g, ""); set({ cover: digits && `isbn:${digits}` }); }} />
          )}
          <p className="muted">{t.url}</p>
        </>
      )}
    </div>
  );
}

function AddTutorial({ add, taken }: { add: (t: Tutorial) => void; taken: string[] }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const link = url.trim();
    setError(null);
    if (!/^https?:\/\/\S+$/.test(link)) return setError(new ApiError(0, "Paste a full link, starting with https://"));
    setBusy(true);
    try {
      const t = await fromLink(link);
      if (taken.includes(t.url)) throw new ApiError(0, "That tutorial is already in this stage.");
      add(t);
      setUrl("");
    } catch (problem) {
      setError(problem as ApiError);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="add">
      <label className="field">Add a tutorial
        <input value={url} placeholder="Paste a link" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />
      </label>
      <button type="button" disabled={busy || !url.trim()} onClick={submit}>Add</button>
      <ErrorText error={error} />
    </div>
  );
}

function Field({ label, value, set, hint, area, ...rest }: {
  label: string; value: string; set: (v: string) => void; hint?: string; area?: boolean; required?: boolean; maxLength?: number;
}) {
  return (
    <label className="field">
      {label}
      {area ? <textarea rows={2} value={value} onChange={(e) => set(e.target.value)} {...rest} /> : <input value={value} onChange={(e) => set(e.target.value)} {...rest} />}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Choice<K extends string>({ label, value, set, options }: { label: string; value: K; set: (v: K) => void; options: Record<K, string> }) {
  return (
    <label className="field">{label}
      <select value={value} onChange={(e) => set(e.target.value as K)}>
        {(Object.entries(options) as [K, string][]).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  );
}
