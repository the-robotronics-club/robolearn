import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, useAction, useGroups, useLibrary, useMe, type Group, type GroupSummary, type Library, type Path } from "../api";
import { PathArt } from "../art";
import { Servo } from "../Servo";
import { ErrorText, Load, dayOf, plural, useTitle } from "../ui";

export const PACES = { 7: "A stage every week", 14: "A stage every two weeks", 0: "No plan, just company" } as const;
export const until = (day: string) => dayOf(day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

export default function Together() {
  useTitle("Learn together");
  const user = useMe().data;
  return (
    <>
      <div className="scene">
        <Servo mood="wave" size={104} />
        <div>
          <h1>Learn together</h1>
          <p className="lead">Take a path with a few others. You move on at the same pace, see how everyone is getting on, and always know who to ask. There’s no ranking, because the robots found it stressful.</p>
        </div>
      </div>
      <Load query={useLibrary()}>
        {(library) => (
          <Load query={useGroups()}>
            {({ mine, others }) => (
              <>
                {mine.length > 0 && <><h2>Your groups</h2><GroupList groups={mine} library={library} /></>}
                <h2>{user && user.role !== "student" ? "All other groups" : "Groups you can join"}</h2>
                {others.length ? <GroupList groups={others} library={library} /> : <p>No open groups at the moment. Somebody has to go first, and you look like somebody.</p>}
                <NewGroup library={library} />
              </>
            )}
          </Load>
        )}
      </Load>
    </>
  );
}

/** Where a group is in its plan, in a few words. */
export function planOf(g: GroupSummary, path: Path): string {
  if (!g.pace) return "no plan, just company";
  return g.until ? `now at stage ${g.stage + 1} of ${path.stages.length}` : "at the end of the plan";
}

export function GroupList({ groups, library }: { groups: GroupSummary[]; library: Library }) {
  return (
    <ul className="roads groups">
      {groups.map((g) => {
        const path = library.paths.find((p) => p.slug === g.path);
        return (
          <li key={g.code}>
            {path ? <PathArt path={path} /> : <span />}
            <div>
              <Link className="strong" to={`/together/${g.code}`}>{g.name}</Link>
              <p className="muted">{path ? `${path.title}, ${planOf(g, path)}` : "Its path has been taken off the site"}</p>
              <p className="muted">{g.count === 1 ? "1 person" : `${g.count} people`}{!g.open && ", by link only"}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function NewGroup({ library }: { library: Library }) {
  const [params] = useSearchParams();
  const wanted = params.get("path") ?? "";
  const paths = library.paths.filter((p) => !p.shelf);
  const me = useMe();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", path: paths.some((p) => p.slug === wanted) ? wanted : "", pace: 7, open: true });
  const send = useAction((json: typeof form) => api<Group>("/groups", { json }), (group) => navigate(`/together/${group.code}`));
  if (me.data === null) {
    return (
      <section>
        <h2>Start a group</h2>
        <p>You need an account for this, so that the others know who they’re waiting for. <Link to="/login" state={{ back: `/together${wanted && `?path=${wanted}`}`, why: "Sign in to start a group or join one, so that the others know who you are." }}>Sign in or create one</Link></p>
      </section>
    );
  }
  if (!me.data) return null;
  return (
    <form className="panel new-group" onSubmit={(e: FormEvent) => { e.preventDefault(); send.mutate(form); }}>
      <h2>Start a group</h2>
      <label className="field">Name<input required maxLength={60} placeholder="The Loose Screws" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="field">Path
        <select required value={form.path} onChange={(e) => setForm({ ...form, path: e.target.value })}>
          <option value="" disabled>Choose one</option>
          {paths.map((p) => <option key={p.slug} value={p.slug}>{p.title} ({plural(p.stages.length, "stage")})</option>)}
        </select>
      </label>
      <PaceAndDoor pace={form.pace} open={form.open} set={(change) => setForm({ ...form, ...change })} />
      <p className="muted">Up to 8 people. Members see each other’s name and what they finish in this path, and nothing else.</p>
      <ErrorText error={send.error} />
      <button className="primary" disabled={send.isPending}>Start the group</button>
    </form>
  );
}

export function PaceAndDoor({ pace, open, set }: { pace: number; open: boolean; set: (change: { pace?: number; open?: boolean }) => void }) {
  return (
    <>
      <label className="field">Pace
        <select value={pace} onChange={(e) => set({ pace: Number(e.target.value) })}>{[7, 14, 0].map((n) => <option key={n} value={n}>{PACES[n as keyof typeof PACES]}</option>)}</select>
      </label>
      <label className="field">Who can join?
        <select value={open ? "open" : "link"} onChange={(e) => set({ open: e.target.value === "open" })}>
          <option value="open">Anyone who finds it on the site</option><option value="link">Only people I send the link to</option>
        </select>
      </label>
    </>
  );
}

/** On the page of a path: your group for it, or the ones that you could join. */
export function TogetherLine({ path }: { path: Path }) {
  const groups = useGroups().data;
  if (!groups) return null;
  const mine = groups.mine.filter((g) => g.path === path.slug);
  const open = groups.others.filter((g) => g.path === path.slug && g.open && !g.full);
  return (
    <p className="together-line">
      {mine.length > 0
        ? <>You’re taking this path with {mine.map((g, i) => <span key={g.code}>{i > 0 && " and "}<Link to={`/together/${g.code}`}>{g.name}</Link></span>)}</>
        : <Link to={`/together?path=${path.slug}`}>{open.length ? `${plural(open.length, "group")} ${open.length === 1 ? "is" : "are"} taking this path. Join in` : "Take this path with others"}</Link>}
    </p>
  );
}
