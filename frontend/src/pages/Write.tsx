import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, tutorialsOf, useAction, useLibrary, useMe, useMyLessons, type MyLesson } from "../api";
import { Scene } from "../Servo";
import { ErrorText, day, plural, useTitle } from "../ui";

export default function Write() {
  useTitle("Write a tutorial");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const me = useMe();
  const begin = useAction(() => api<{ code: string }>("/lessons", { json: { path: params.get("path") ?? "" } }), ({ code }) => navigate(`/write/${code}`));
  const here = `/write${params.size ? `?${params}` : ""}`;
  return (
    <div className="together">
      <Scene mood="idle">
        <h1>Write a tutorial</h1>
        <p className="lead">You made something work. Tell the next person how, before you forget which wire it was.</p>
      </Scene>
      <ol>
        <li>Write it in steps, with pictures, code and videos. It’s saved while you type.</li>
        <li>Send it. An instructor reads it, and may ask you to change something.</li>
        <li>It appears in its path with your name on it, and people can tick it, thank you for it and ask you things.</li>
      </ol>
      {me.isSuccess && (me.data
        ? <p><button className="primary" disabled={begin.isPending} onClick={() => begin.mutate(undefined)}>Start writing</button></p>
        : <p>You need an account for this, so that we know who to thank. <Link to="/login" state={{ back: here, why: "Sign in to write a tutorial. Your name goes on it, so make it a good one. The tutorial, that is." }}>Sign in or create one</Link></p>)}
      <ErrorText error={begin.error} />
      <MyLessons heading />
    </div>
  );
}

const STATES: Record<MyLesson["state"], string> = { draft: "Draft", waiting: "An instructor is going to read it", back: "Sent back to you", live: "On the site" };

/** What you wrote, or a hint that you could. */
export function MyLessons({ heading }: { heading?: boolean }) {
  const user = useMe().data;
  const lessons = useMyLessons(!!user).data;
  const listed = new Set(useLibrary().data?.paths.flatMap(tutorialsOf).map((t) => t.url));
  if (!lessons) return null;
  if (!lessons.length) return heading ? null : <p>Made something work lately? <Link to="/write">Write a tutorial about it</Link></p>;
  return (
    <section>
      <h2>Your tutorials</h2>
      <ul className="finished">
        {lessons.map((x) => (
          <li key={x.code}>
            <Link to={x.state === "live" ? `/tutorials/${x.code}` : `/write/${x.code}`}>{x.title || "Untitled"}</Link>{" "}
            <span className="muted">
              {STATES[x.state]}{x.live && x.state !== "live" && ", while readers see the earlier version"}{x.state === "live" && !listed.has(`/tutorials/${x.code}`) && ", but in no path at the moment"}, {day(x.changed_at)}
              {x.questions > 0 && <>. <Link to={`/tutorials/${x.code}`}>{plural(x.questions, "question")}</Link></>}
            </span>
            {x.state === "back" && <p className="said">“{x.remark}”</p>}
          </li>
        ))}
      </ul>
      {!heading && <p><Link to="/write">Write another</Link></p>}
    </section>
  );
}
