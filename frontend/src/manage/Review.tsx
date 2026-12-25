import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, isOurs, tutorialsOf, useAction, useDraft, useLibrary, type Draft, type Library } from "../api";
import { Choice } from "../forms";
import { Steps, lessonFacts } from "../Lesson";
import { ErrorText, Load } from "../ui";

/** An instructor reads what a member has sent, and publishes it or sends it back. */
export default function Review() {
  const { code = "" } = useParams();
  const draft = useDraft(code);
  const library = useLibrary();
  if (draft.error?.status === 404) return <p>This one isn’t waiting any more. Another instructor may have dealt with it, or its author has taken it back. <Link to="/manage/suggestions">See the others</Link></p>;
  return <Load query={draft}>{(d) => <Load query={library}>{(all) => <Reading d={d} library={all} />}</Load>}</Load>;
}

function Reading({ d, library }: { d: Draft; library: Library }) {
  const navigate = useNavigate();
  const paths = library.paths.filter((p) => !p.shelf);
  const listed = library.paths.filter((p) => tutorialsOf(p).some((t) => isOurs(t) && t.url === `/tutorials/${d.code}`));
  const [path, setPath] = useState(d.text.path);
  const [stage, setStage] = useState(d.text.stage);
  const [remark, setRemark] = useState("");
  const [returning, setReturning] = useState(false);
  const stages = paths.find((p) => p.slug === path)?.stages ?? [];
  const publish = useAction(() => api(`/manage/lessons/${d.code}/publish`, { json: { version: d.version, path, stage } }), () => navigate(`/tutorials/${d.code}`), ["draft", d.code]);
  const back = useAction(() => api(`/manage/lessons/${d.code}/return`, { json: { version: d.version, remark } }), () => navigate("/manage/suggestions"), ["draft", d.code]);
  return (
    <>
      <p className="muted"><Link to="/manage/suggestions">Suggestions</Link> · sent by {d.by}{d.live && <> · a new version of <Link to={`/tutorials/${d.code}`}>the one on the site</Link></>}</p>
      <article className="lesson">
        <header><h1>{d.text.title}</h1><p className="lead">{d.text.note}</p><p className="muted">{lessonFacts(d.text, d.by)}</p></header>
        <Steps text={d.text} />
      </article>
      <div className="save-bar verdict">
        <ErrorText error={publish.error ?? back.error} />
        {returning ? (
          <form onSubmit={(e) => { e.preventDefault(); back.mutate(undefined); }}>
            <label className="field">What should {d.by} change?<textarea autoFocus required rows={3} minLength={3} maxLength={1000} value={remark} onChange={(e) => setRemark(e.target.value)} /><small>Say what’s good about it too. Someone spent an evening on this.</small></label>
            <div className="actions"><button className="primary" disabled={back.isPending}>Send it back</button><button type="button" className="link" onClick={() => setReturning(false)}>Cancel</button></div>
          </form>
        ) : (
          <>
            {listed.length === 0 && (
              <div className="row">
                <Choice label="Path" value={path} set={(slug) => { setPath(slug); setStage(0); }} options={{ "": "Choose one", ...Object.fromEntries(paths.map((p) => [p.slug, p.title])) }} />
                {stages.length > 0 && <Choice label="Stage" value={String(stage)} set={(n) => setStage(Number(n))} options={Object.fromEntries(stages.map((s, i) => [String(i), `${i + 1}. ${s.title}`]))} />}
              </div>
            )}
            <div className="actions">
              <button className="primary" disabled={publish.isPending || (listed.length === 0 && !stages.length)} onClick={() => publish.mutate(undefined)}>Publish</button>
              <button onClick={() => setReturning(true)}>Send it back</button>
              <span className="muted">{listed.length ? `It stays where it is, in ${listed.map((p) => p.title).join(" and ")}.` : "It goes at the end of that stage. You can move it under Paths."}</span>
            </div>
          </>
        )}
      </div>
    </>
  );
}
