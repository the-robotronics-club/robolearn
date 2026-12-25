import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, useAction, useMe, type Post, type Question } from "./api";
import { ErrorText, day, plural } from "./ui";

/** Questions under a project. ?question=12 in the address opens the list at that question. */
export function Questions({ project, title, questions }: { project: string; title: string; questions: Question[] }) {
  const { pathname, search, hash } = useLocation();
  const user = useMe().data;
  const wanted = Number(new URLSearchParams(search).get("question"));
  const found = questions.some((q) => q.id === wanted);
  const [open, setOpen] = useState(false);
  const target = useRef<HTMLLIElement>(null);
  useEffect(() => { if (found) setOpen(true); }, [found, wanted]);
  useEffect(() => {
    if (open && found) requestAnimationFrame(() => target.current?.scrollIntoView({ block: "center" }));
  }, [open, found, wanted]);
  return (
    <section className="questions">
      <button className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span aria-hidden>{open ? "▾" : "▸"}</span> {questions.length ? plural(questions.length, "question") : "Stuck? Ask away, we’ve all been there"}<span className="sr"> about {title}</span>
      </button>
      {open && (
        <>
          <ul>
            {questions.map((q) => (
              <li key={q.id} ref={q.id === wanted ? target : undefined} className={q.id === wanted ? "wanted" : undefined}>
                <Message post={q} />
                {q.answers.length > 0 && <ul>{q.answers.map((a) => <li key={a.id}><Message post={a} /></li>)}</ul>}
                {user && <Write label="Answer" send={`/questions/${q.id}/answers`} />}
              </li>
            ))}
          </ul>
          {user
            ? <Write label="Ask a question" send="/questions" project={project} hint="Say what you tried, what you expected and what happened instead. “It doesn’t work” makes us sad and tells us nothing." />
            : user === null && <p><Link to="/login" state={{ back: pathname + search + hash, why: "Sign in to ask and answer questions. We like to know who we’re talking to." }}>Sign in</Link> to ask or answer.</p>}
        </>
      )}
    </section>
  );
}

/** Plain text, with web addresses made clickable. */
function Text({ children }: { children: string }) {
  const parts = children.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]}'])/);
  return <p className="said">{parts.map((x, i): ReactNode => (i % 2 ? <a key={i} href={x} target="_blank" rel="noopener noreferrer nofollow ugc">{x}</a> : x))}</p>;
}

function Message({ post }: { post: Post }) {
  const user = useMe().data;
  const remove = useAction(() => api(`/questions/${post.id}`, { method: "DELETE" }));
  const may = post.mine || (user && user.role !== "student");
  return (
    <>
      {post.body ? <Text>{post.body}</Text> : <p className="muted">This question was taken back.</p>}
      <p className="facts">
        {post.by && <>{post.by}{post.staff && <span className="best">Instructor</span>}, </>}{day(post.at)}
        {may && <button className="link" disabled={remove.isPending} onClick={() => confirm("Remove this?") && remove.mutate(undefined)}>Remove</button>}
      </p>
      <ErrorText error={remove.error} />
    </>
  );
}

function Write({ label, send, project, hint }: { label: string; send: string; project?: string; hint?: string }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const action = useAction(() => api(send, { json: project ? { project, body } : { body } }), () => { setBody(""); setOpen(false); });
  if (!open) return <button className={project ? undefined : "link"} onClick={() => setOpen(true)}>{label}</button>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); action.mutate(undefined); }}>
      <label className="field">{label}<textarea autoFocus required rows={project ? 4 : 2} minLength={2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />{hint && <small>{hint}</small>}</label>
      <ErrorText error={action.error} />
      <div className="actions"><button className="primary" disabled={action.isPending}>Send</button><button type="button" className="link" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}
