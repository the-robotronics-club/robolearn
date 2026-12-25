import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError, api, isOurs, tutorialsOf, useAction, useDraft, useLibrary, useMe, waitFor, type Draft, type LessonText, type Library, type Part, type Step } from "../api";
import { Choice, Field, Moves, swap } from "../forms";
import { Picture, Steps, VideoPart, lessonFacts } from "../Lesson";
import { Scene } from "../Servo";
import { ErrorText, Load, Notice, useTitle } from "../ui";

/** The page on which a member writes a tutorial. */
export default function WriteLesson() {
  const { code = "" } = useParams();
  const me = useMe();
  const draft = useDraft(code);
  const library = useLibrary();
  if (me.isSuccess && !me.data) {
    return <Scene mood="away"><h1>Whose tutorial is this?</h1><p>We’d rather not read other people’s drafts. <Link to="/login" state={{ back: `/write/${code}`, why: "Sign in to go on writing. Nothing has run away in the meantime." }}>Sign in</Link> if it’s yours.</p></Scene>;
  }
  if (draft.error?.status === 404 || (draft.data && !draft.data.mine)) {
    return <Scene mood="lost"><h1>There’s no draft here</h1><p>Either it has been deleted, or it belongs to someone else. <Link to="/write">See yours</Link></p></Scene>;
  }
  return (
    <Load query={draft}>
      {(start) => <Load query={library}>{(all) => (start.state === "waiting" ? <Waiting draft={start} /> : <Form start={start} library={all} />)}</Load>}
    </Load>
  );
}

const Whole = ({ text, by }: { text: LessonText; by: string }) => (
  <article className="lesson">
    <header><h1>{text.title || "Untitled"}</h1><p className="lead">{text.note}</p><p className="muted">{lessonFacts(text, by)}</p></header>
    <Steps text={text} />
  </article>
);

function Waiting({ draft }: { draft: Draft }) {
  useTitle(draft.text.title);
  const recall = useAction(() => api(`/lessons/${draft.code}/recall`, { json: { version: draft.version } }));
  return (
    <>
      <div className="panel">
        <p>Sent! An instructor is going to read this. You’ll find their answer under <Link to="/write">your tutorials</Link>. Until then, take a walk. You’ve earned it.</p>
        <button disabled={recall.isPending} onClick={() => recall.mutate(undefined)}>Take it back to change something</button>
        <ErrorText error={recall.error} />
      </div>
      <Whole text={draft.text} by={draft.by} />
    </>
  );
}

/** Saves a moment after the last change, and again when that fails or the page is closed. */
function useSaved(start: Draft) {
  const [text, setText] = useState(start.text);
  const [saved, setSaved] = useState(start.text);
  const [error, setError] = useState<ApiError | null>(null);
  const now = useRef({ text, saved: start.text, version: start.version, running: null as Promise<boolean> | null });
  const change = (next: LessonText) => { now.current.text = next; setText(next); };
  const save = (): Promise<boolean> => {
    const at = now.current;
    if (at.running) return at.running;
    if (at.text === at.saved) return Promise.resolve(true);
    at.running = (async () => {
      try {
        while (at.text !== at.saved) {
          const sent = at.text;
          at.version = (await api<{ version: number }>(`/lessons/${start.code}`, { method: "PUT", json: { version: at.version, draft: sent } })).version;
          at.saved = sent;
          setSaved(sent);
        }
        setError(null);
        return true;
      } catch (problem) {
        setError(problem as ApiError);
        return false;
      } finally {
        at.running = null;
      }
    })();
    return at.running;
  };
  const dirty = text !== saved;
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(save, 900);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => { clearTimeout(timer); removeEventListener("beforeunload", warn); };
  }, [text, dirty]);
  // Without a connection, it keeps trying. A refusal has to be read by a person first.
  useEffect(() => {
    if (!error || (error.status > 0 && error.status < 500)) return;
    const timer = setInterval(save, 8000);
    return () => clearInterval(timer);
  }, [error]);
  useEffect(() => () => waitFor(save()), []);
  return { text, change, save, dirty, error, version: () => now.current.version };
}

const empty = { text: { type: "text", text: "" }, code: { type: "code", text: "", file: "" }, video: { type: "video", id: "" } } satisfies Record<string, Part>;

function Form({ start, library }: { start: Draft; library: Library }) {
  const { text, change, save, dirty, error, version } = useSaved(start);
  useTitle(text.title || "Write a tutorial");
  const navigate = useNavigate();
  const staff = useMe().data?.role !== "student";
  const [looking, look] = useState(false);
  const [tools, setTools] = useState(text.tools.join(", "));
  const paths = library.paths.filter((p) => !p.shelf);
  const listed = library.paths.filter((p) => tutorialsOf(p).some((t) => isOurs(t) && t.url === `/tutorials/${start.code}`));
  const stages = paths.find((p) => p.slug === text.path)?.stages ?? [];
  const patch = (part: Partial<LessonText>) => change({ ...text, ...part });
  // Pictures arrive later, when the text may have moved on.
  const latest = useRef(text);
  latest.current = text;
  const setStep = (i: number, step: Partial<Step>) => {
    const next = { ...latest.current, steps: latest.current.steps.map((s, j) => (i === j ? { ...s, ...step } : s)) };
    latest.current = next;
    change(next);
  };
  const send = useAction(async () => {
    if (!(await save())) throw new ApiError(0, "Your last change isn’t saved yet, so nothing was sent.");
    return api<{ state: string }>(`/lessons/${start.code}/send`, { json: { version: version() } });
  }, ({ state }) => { scrollTo(0, 0); if (state === "live") navigate(`/tutorials/${start.code}`); });
  const remove = useAction(() => api(`/lessons/${start.code}`, { method: "DELETE" }), () => navigate("/write"), ["draft", start.code]);

  return (
    <form className="editor write" onSubmit={(e) => { e.preventDefault(); send.mutate(undefined); }}>
      {looking ? <Whole text={text} by={start.by} /> : (
        <>
          <h1>{text.title || "Write a tutorial"}</h1>
          {start.state === "back" && <Notice>{`An instructor has read it and says: “${start.remark}”`}</Notice>}
          {start.live && <Notice>It’s on the site. Readers keep seeing the earlier version until {staff ? "you publish" : "an instructor has read"} your changes.</Notice>}
          <Field label="Title" value={text.title} maxLength={120} set={(title) => patch({ title })} hint="What people will have made at the end: “Make a servo wave at you”" />
          <Field label="What will they learn?" value={text.note} area maxLength={300} set={(note) => patch({ note })} hint="One sentence. It’s shown under the title." />
          <div className="row">
            {listed.length > 0
              ? <p className="field">Where it is<br />{listed.map((p) => p.title).join(" and ")}</p>
              : <>
                  <Choice label="Path" value={text.path} set={(path) => patch({ path, stage: 0 })} options={{ "": staff ? "Choose one" : "Not sure, you choose", ...Object.fromEntries(paths.map((p) => [p.slug, p.title])) }} />
                  {stages.length > 0 && <Choice label="Stage" value={String(text.stage)} set={(stage) => patch({ stage: Number(stage) })} options={Object.fromEntries(stages.map((s, i) => [String(i), `${i + 1}. ${s.title}`]))} />}
                </>}
          </div>
          <div className="row">
            <Choice label="Level" value={text.level} set={(level) => patch({ level })} options={{ beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" }} />
            <Field label="How long it takes" value={text.length} maxLength={40} set={(length) => patch({ length })} hint="Such as 45 min. Be honest." />
            <Field label="Uses" value={tools} set={(v) => { setTools(v); patch({ tools: v.split(",").map((x) => x.trim().slice(0, 30)).filter(Boolean).slice(0, 8) }); }} hint="Up to 8, separated by commas: Arduino Uno, servo, Python" />
          </div>
          <h2>The steps</h2>
          <p>Start a line with <code>-</code> to make a list. Put <code>`code`</code> between backticks and <code>**important words**</code> between stars. You can paste a picture or drop it on a step.</p>
          {text.steps.map((s, i) => (
            <StepFields key={i} step={s} i={i} set={(step) => setStep(i, step)} now={() => latest.current.steps[i]}>
              <Moves what={`step ${i + 1}`} i={i} n={text.steps.length} move={(j) => patch({ steps: swap(text.steps, i, j) })}
                remove={() => (!s.parts.some((p) => p.type === "picture" || (p.type === "video" ? p.id : p.text.trim())) || confirm(`Remove step ${i + 1}${s.title && `, “${s.title}”`}, and everything in it?`)) && patch({ steps: text.steps.filter((_, k) => k !== i) })} />
            </StepFields>
          ))}
          {text.steps.length < 30 && <button type="button" onClick={() => patch({ steps: [...text.steps, { title: "", parts: [empty.text] }] })}>Add a step</button>}
        </>
      )}
      <div className="save-bar">
        <ErrorText error={send.error ?? remove.error ?? error} />
        <div className="actions">
          <button className="primary" disabled={send.isPending}>{staff ? "Publish" : "Send to the instructors"}</button>
          <button type="button" aria-pressed={looking} onClick={() => { look(!looking); scrollTo(0, 0); }}>{looking ? "Go on writing" : "Preview"}</button>
          <span className="muted" role="status">{!dirty ? "Saved" : error ? "Not saved" : "Saving…"}</span>
          <button type="button" className="danger" disabled={remove.isPending} onClick={() => confirm(`Delete “${text.title || "Untitled"}”${start.live ? " and take it off the site" : ""}? It can’t be brought back.`) && remove.mutate(undefined)}>Delete</button>
        </div>
      </div>
    </form>
  );
}

function StepFields({ step, i, set, now, children }: { step: Step; i: number; set: (change: Partial<Step>) => void; now: () => Step | undefined; children: ReactNode }) {
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const setPart = (k: number, part: Part) => set({ parts: step.parts.map((p, j) => (j === k ? part : p)) });
  const add = (part: Part) => set({ parts: [...step.parts, part] });
  const full = step.parts.length >= 20;

  const take = async (files: File[]) => {
    setError(null);
    for (const file of files) {
      setBusy((n) => n + 1);
      try {
        const { name } = await api<{ name: string }>("/pictures", { picture: await shrink(file) });
        const parts = now()?.parts;
        if (parts && parts.length < 20) set({ parts: [...parts, { type: "picture", file: name, caption: "" }] });
      } catch (problem) {
        setError(problem instanceof ApiError ? problem : new ApiError(0, "That picture didn’t want to come along. Try another one."));
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };
  const given = (e: ClipboardEvent | DragEvent, data: DataTransfer) => {
    const files = [...data.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) { e.preventDefault(); take(files); }
  };
  return (
    <fieldset onPaste={(e) => given(e, e.clipboardData)} onDrop={(e) => given(e, e.dataTransfer)} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}>
      <legend>Step {i + 1}</legend>
      <div className="row">
        <Field label="Title" value={step.title} maxLength={100} set={(title) => set({ title })} />
        {children}
      </div>
      {step.parts.map((p, k) => (
        <div key={k} className="part-fields">
          <PartFields part={p} set={(part) => setPart(k, part)} />
          <Moves what={`this ${p.type}`} i={k} n={step.parts.length} move={(j) => set({ parts: swap(step.parts, k, j) })} remove={() => set({ parts: step.parts.filter((_, j) => j !== k) })} />
        </div>
      ))}
      {busy > 0 && <p className="muted" role="status">Squeezing your picture through the cable…</p>}
      <ErrorText error={error} />
      <div className="add-part">
        <span className="muted">Add</span>
        <button type="button" disabled={full} onClick={() => add(empty.text)}>Text</button>
        <button type="button" disabled={full} onClick={() => chooser.current?.click()}>Pictures</button>
        <button type="button" disabled={full} onClick={() => add(empty.code)}>Code</button>
        <button type="button" disabled={full} onClick={() => add(empty.video)}>Video</button>
        <input ref={chooser} type="file" accept="image/*" multiple hidden aria-label={`Pictures for step ${i + 1}`} onChange={(e) => { take([...(e.target.files ?? [])]); e.target.value = ""; }} />
      </div>
    </fieldset>
  );
}

const rows = (text: string, width: number, least: number) => Math.min(24, Math.max(least, text.split("\n").reduce((n, line) => n + 1 + Math.floor(line.length / width), 0)));

function PartFields({ part, set }: { part: Part; set: (part: Part) => void }) {
  if (part.type === "text") return <textarea aria-label="Text" rows={rows(part.text, 80, 3)} maxLength={6000} value={part.text} placeholder="What to do, and how to tell that it worked" onChange={(e) => set({ ...part, text: e.target.value })} />;
  if (part.type === "code") {
    return (
      <div>
        <input aria-label="Name of the file" maxLength={60} value={part.file} placeholder="Name of the file (optional), such as wave.ino" onChange={(e) => set({ ...part, file: e.target.value })} />
        <textarea className="mono" aria-label="Code" rows={rows(part.text, 1000, 5)} maxLength={12000} wrap="off" spellCheck={false} autoCapitalize="off" value={part.text} placeholder="Paste your code. The version that works, please." onChange={(e) => set({ ...part, text: e.target.value })} />
      </div>
    );
  }
  if (part.type === "picture") {
    return <div className="picture-fields"><Picture file={part.file} alt={part.caption} /><input aria-label="Caption" maxLength={200} value={part.caption} placeholder="What does it show?" onChange={(e) => set({ ...part, caption: e.target.value })} /></div>;
  }
  return <VideoFields id={part.id} set={(id) => set({ ...part, id })} />;
}

/** The id in a link to a YouTube video, or nothing. */
export const videoIn = (link: string) =>
  link.trim().match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/)?.[1];

function VideoFields({ id, set }: { id: string; set: (id: string) => void }) {
  const [link, setLink] = useState("");
  if (id) return <div className="picture-fields"><VideoPart id={id} title="Your video" /><button type="button" className="link" onClick={() => { setLink(""); set(""); }}>Use another video</button></div>;
  return (
    <label className="field">Link of a YouTube video
      <input value={link} placeholder="https://youtu.be/…" onChange={(e) => { setLink(e.target.value); const found = videoIn(e.target.value); if (found) set(found); }} />
      <small>{link.trim() && !videoIn(link) ? "That doesn’t look like the link of a single YouTube video." : "Your own video? Put it on YouTube first. “Unlisted” works too."}</small>
    </label>
  );
}

/** A copy that is small enough to send. It’s drawn anew, so where and when a photo was taken stays behind. */
async function shrink(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file).catch(() => { throw new ApiError(0, `This browser can’t open ${file.name}. Save it as a JPEG or PNG and try again.`); });
  for (const [side, quality] of [[1600, 0.86], [1600, 0.7], [1200, 0.7], [800, 0.6]]) {
    const scale = Math.min(1, side / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "#fff"; // behind see-through parts, which a JPEG cannot have
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.imageSmoothingQuality = "high";
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (small && small.size < 900_000) return small;
  }
  throw new ApiError(0, `${file.name} is too large, even after squeezing it.`);
}
