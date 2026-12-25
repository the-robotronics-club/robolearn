import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, useAction, useLibrary, type Path, type Tutorial } from "./api";
import { ErrorText, Notice } from "./ui";

type Message = { kind: "tutorial" | "problem"; url: string; note: string; path: string };
const send = (json: Message) => api("/suggestions", { json });

/** For anyone: a link that belongs on the site. An instructor looks at it before it is added. */
export function SuggestTutorial({ path }: { path?: Path }) {
  const paths = useLibrary().data?.paths ?? [];
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [where, setWhere] = useState(path?.slug ?? "");
  const [thanks, setThanks] = useState(false);
  const action = useAction(send, () => { setThanks(true); setOpen(false); setUrl(""); setNote(""); });
  const submit = (e: FormEvent) => { e.preventDefault(); action.mutate({ kind: "tutorial", url, note, path: where }); };
  if (!open) {
    return (
      <div className="suggest">
        {thanks && <Notice>Thank you, you have good taste. An instructor will look at it.</Notice>}
        <p>Did we miss your favourite? <button className="link" onClick={() => { setOpen(true); setThanks(false); }}>Suggest {thanks ? "another" : "it"}</button></p>
        <p>Know something that nobody explains well? <Link to={path && !path.shelf ? `/write?path=${path.slug}` : "/write"}>Write a tutorial about it</Link></p>
      </div>
    );
  }
  return (
    <form className="suggest panel" onSubmit={submit}>
      <h2>Suggest a tutorial, course or book</h2>
      <label className="field">Link<input type="url" required maxLength={500} autoFocus value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} /></label>
      <label className="field">Where does it belong?
        <select value={where} onChange={(e) => setWhere(e.target.value)}>
          <option value="">Not sure</option>
          {paths.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}
        </select>
      </label>
      <label className="field">Convince us (optional)<textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <ErrorText error={action.error} />
      <div className="actions"><button className="primary" disabled={action.isPending}>Send</button><button type="button" className="link" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}

/** For anyone: something is wrong with a tutorial. */
export function ReportProblem({ t, close }: { t: Tutorial; close: () => void }) {
  const [note, setNote] = useState("");
  const action = useAction(send);
  if (action.isSuccess) return <Notice>Well spotted, detective. An instructor will look into it.</Notice>;
  return (
    <form className="report" onSubmit={(e) => { e.preventDefault(); action.mutate({ kind: "problem", url: t.url, note, path: "" }); }}>
      <label className="field">What has it done to you? (optional)
        <input autoFocus maxLength={500} value={note} placeholder="The page is gone, the video is private, it is out of date…" onChange={(e) => setNote(e.target.value)} />
      </label>
      <ErrorText error={action.error} />
      <div className="actions"><button className="primary" disabled={action.isPending}>Report</button><button type="button" className="link" onClick={close}>Cancel</button></div>
    </form>
  );
}
