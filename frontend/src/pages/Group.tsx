import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, itemsOf, useAction, useGroup, useLibrary, useMe, type Group, type GroupMember, type Item, type Path } from "../api";
import { PathArt, tint } from "../art";
import { Stop, stagesOf } from "../Journey";
import { Scene } from "../Servo";
import { CopyField, ErrorText, Load, Notice, dayOf, inside, plural, useTitle } from "../ui";
import { PACES, PaceAndDoor, planOf, until } from "./Together";

export default function GroupPage() {
  const { code = "" } = useParams();
  const group = useGroup(code);
  const library = useLibrary();
  useTitle(group.data?.name ?? "Learn together");
  if (group.error?.status === 404) return <Scene mood="lost"><h1>This group isn’t here</h1><p>{group.error.message} <Link to="/together">See the other groups</Link></p></Scene>;
  return (
    <Load query={library}>
      {(library) => (
        <Load query={group}>
          {(g) => {
            const path = library.paths.find((p) => p.slug === g.path);
            return g.members ? <Inside g={g} members={g.members} path={path} /> : <Invitation g={g} path={path} />;
          }}
        </Load>
      )}
    </Load>
  );
}

function Invitation({ g, path }: { g: Group; path?: Path }) {
  const me = useMe();
  const navigate = useNavigate();
  const join = useAction(() => api(`/groups/${g.code}/join`, { method: "POST" }));
  const close = useAction(() => api(`/groups/${g.code}`, { method: "DELETE" }), () => navigate("/together"), ["group", g.code]);
  const staff = me.data && me.data.role !== "student";
  return (
    <Scene mood={g.removed || g.full ? "shrug" : "wave"}>
      <h1>{g.removed ? `You’re no longer in “${g.name}”` : `Join “${g.name}”?`}</h1>
      {path && <p className="lead">{g.count === 1 ? "One person is" : `${g.count} people are`} taking <Link to={`/paths/${path.slug}`}>{path.title}</Link> {g.count === 1 ? "and would like some company" : "together"}, {planOf(g, path)}{g.until && <>, “{path.stages[g.stage]?.title}”</>}.</p>}
      {g.removed ? <p>You can <Link to="/together">join another group or start your own</Link>.</p>
        : g.full ? <p>It’s full, sorry. <Link to={`/together?path=${g.path}`}>Start a group of your own</Link>, or ask them to breathe in.</p>
          : <p>The others will see your name and what you finish in this path. Nothing else, and you can leave whenever you like.</p>}
      <ErrorText error={join.error ?? close.error} />
      <div className="actions">
        {!g.removed && !g.full && (me.data
          ? <button className="primary" disabled={join.isPending} onClick={() => join.mutate(undefined)}>Join the group</button>
          : me.isSuccess && <Link className="button primary" to="/login" state={{ back: `/together/${g.code}`, why: `Sign in or create an account to join “${g.name}”, so that the others know who you are.` }}>Sign in to join</Link>)}
        {staff && <button className="danger" disabled={close.isPending} onClick={() => confirm(`Close the group “${g.name}” for everyone in it? This cannot be undone.`) && close.mutate(undefined)}>Close this group</button>}
      </div>
    </Scene>
  );
}

const names = (all: GroupMember[]) => all.map((m) => m.name).join(", ").replace(/, ([^,]*)$/, " and $1");

function Inside({ g, members, path }: { g: Group; members: GroupMember[]; path?: Path }) {
  const navigate = useNavigate();
  const leave = useAction(() => api(`/groups/${g.code}/leave`, { method: "POST" }), () => navigate("/together"), ["group", g.code]);
  const alone = members.length === 1;
  const goodbye = alone ? `Leave “${g.name}”? You’re the last one, so the group will be gone.` : `Leave “${g.name}”? Your progress stays yours.`;
  const farewell = <button className="link" disabled={leave.isPending} onClick={() => confirm(goodbye) && leave.mutate(undefined)}>Leave the group</button>;
  if (!path) return <Scene mood="shrug"><h1>{g.name}</h1><p>The path you were taking has been removed from the site, so there’s nothing left to walk on. {farewell}</p><ErrorText error={leave.error} /></Scene>;

  const items = itemsOf(path);
  const byKey = new Map(items.map((x) => [x.key, x]));
  const done = members.map((m) => ({ m, stages: stagesOf(path, new Set(m.done)) }));
  const whole = (i: number) => done.filter(({ stages }) => stages[i].of > 0 && stages[i].n === stages[i].of).map(({ m }) => m);
  const now = g.pace ? g.stage : null;
  const ahead = now === null ? [] : whole(now);
  const others = ahead.filter((m) => !m.you);
  const ticks = members.flatMap((m) => m.done).map((key) => byKey.get(key)).filter((x) => x !== undefined);
  const built = ticks.filter((x) => x.project).length;
  const everyone = alone ? -1 : path.stages.findLastIndex((_, i) => whole(i).length === members.length);
  return (
    <div className="group" style={tint(path)}>
      <header>
        <PathArt path={path} />
        <div>
          <h1>{g.name}</h1>
          <p className="lead">{alone ? "Just you so far" : `${members.length} of you`}, taking <Link to={`/paths/${path.slug}`}>{path.title}</Link> together.</p>
          {now !== null && (
            <div className="now-at">
              <p>{g.until ? <>Stage {now + 1} of {path.stages.length}, until {until(g.until)}</> : "The plan has reached its end. Nobody has to stop, though."}</p>
              {g.until && <p><Link className="strong" to={`/paths/${path.slug}#stage-${now + 1}`}>{path.stages[now].title}</Link></p>}
              {others.length > 0 && <p>{names(others)} {others.length === 1 ? "has" : "have"} finished it already, so ask {others.length === 1 ? "them" : "one of them"} when you’re stuck.</p>}
              {ahead.some((m) => m.you) && <p>You’ve finished it. Look wise, somebody may come to you with questions.</p>}
            </div>
          )}
        </div>
      </header>

      <h2>Who is where</h2>
      <ul className="members">
        {done.map(({ m, stages }) => (
          <li key={m.id}>
            <span className="strong">{m.name}{m.you && <span className="muted"> (you)</span>}</span>
            <ol>
              {stages.map((s, i) => (
                <li key={i} aria-label={`Stage ${i + 1}: ${s.title}, ${s.n} of ${s.of} finished`} title={`${s.title}: ${s.n} of ${s.of}`} className={i === now ? "planned" : undefined}><Stop i={i} n={s.n} of={s.of} /></li>
              ))}
            </ol>
          </li>
        ))}
      </ul>
      <p className="muted">In the order you joined. A ring fills up as a stage gets finished{now !== null && ", and the orange dot marks where the plan is"}.</p>
      {ticks.length > 0 && <p>{alone ? "You have" : "Together you have"} finished {plural(ticks.length - built, "tutorial")}{built > 0 && ` and built ${plural(built, "project")}`}.{everyone >= 0 && ` All of you have finished stage ${everyone + 1}. That calls for a group photo.`}</p>}
      {!!g.recent?.length && (
        <>
          <h2>Lately</h2>
          <ul className="lately">{g.recent.map((r) => <Lately key={`${r.id} ${r.key}`} who={members.find((m) => m.id === r.id)} x={byKey.get(r.key)} on={r.on} />)}</ul>
        </>
      )}

      <div className="group-tools">
        <Invite g={g} path={path} />
        {g.keeper && <Settings g={g} path={path} members={members} />}
      </div>
      <ErrorText error={leave.error} />
      <p>{farewell}</p>
    </div>
  );
}

function Lately({ who, x, on }: { who?: GroupMember; x?: Item; on: string }) {
  if (!who || !x) return null;
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - dayOf(on).getTime()) / 86_400_000);
  return (
    <li>
      <span>{who.you ? "You" : who.name} {x.project ? "built" : "finished"} <Link to={`/paths/${x.path.slug}#${x.place}`}>{x.project?.title ?? x.tutorial!.title}</Link></span>
      <span className="muted">{days <= 0 ? "today" : days === 1 ? "yesterday" : dayOf(on).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
    </li>
  );
}

function Invite({ g, path }: { g: Group; path: Path }) {
  const url = `${location.origin}/together/${g.code}`;
  const text = `I’m learning robotics with “${g.name}” (${inside(path.title)}) and there’s a seat left with your name on it: ${url}`;
  return (
    <section className="panel">
      <h2>Bring someone along</h2>
      {g.full ? <p>The group is full: 8 is the most. If somebody leaves, the link works again.</p> : (
        <>
          <p>Anyone with this link can join.</p>
          <CopyField label="Link to this group" value={url} />
          <p className="under"><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Send it on WhatsApp ↗</a></p>
        </>
      )}
    </section>
  );
}

/** For whoever has been in the group the longest. */
function Settings({ g, path, members }: { g: Group; path: Path; members: GroupMember[] }) {
  const { name, pace, open, stage } = g;
  const [form, setForm] = useState<{ name: string; pace: number; open: boolean; stage: number }>({ name, pace, open, stage });
  // The plan moves on by itself. A page that was left open must not save the old stage again.
  useEffect(() => setForm({ name, pace, open, stage }), [name, pace, open, stage]);
  const save = useAction((json: typeof form) => api(`/groups/${g.code}`, { method: "PUT", json }));
  const remove = useAction((m: GroupMember) => api(`/groups/${g.code}/members/${m.id}`, { method: "DELETE" }));
  const same = form.name === name && form.pace === pace && form.open === open && form.stage === stage;
  const rest = members.filter((m) => !m.you);
  return (
    <section className="panel">
      <h2>You look after this group</h2>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(form); }}>
        <label className="field">Name<input required maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <PaceAndDoor pace={form.pace} open={form.open} set={(change) => setForm({ ...form, ...change })} />
        {form.pace > 0 && (
          <label className="field">The group is at
            <select value={form.stage} onChange={(e) => setForm({ ...form, stage: Number(e.target.value) })}>{path.stages.map((s, i) => <option key={i} value={i}>{i + 1}. {s.title}</option>)}</select>
            <small>{form.pace === pace && form.stage === stage ? `${PACES[g.pace]}, by itself. Pick another stage if you fell behind or raced ahead.` : "The clock for this stage starts today."}</small>
          </label>
        )}
        <ErrorText error={save.error} />
        <button className="primary" disabled={same || save.isPending}>Save</button>
      </form>
      {rest.length > 0 && (
        <details>
          <summary>Take somebody out</summary>
          <p>They can’t come back in, so talk to them first.</p>
          <ul>{rest.map((m) => <li key={m.id}>{m.name} <button className="link" disabled={remove.isPending} onClick={() => confirm(`Take ${m.name} out of the group? They will not be able to join it again.`) && remove.mutate(m)}>Take out<span className="sr">: {m.name}</span></button></li>)}</ul>
          <ErrorText error={remove.error} />
        </details>
      )}
      {save.isSuccess && same && <Notice>Saved. Your subjects have been informed.</Notice>}
    </section>
  );
}
