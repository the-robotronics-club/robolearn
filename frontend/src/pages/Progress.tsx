import { Link } from "react-router-dom";
import { challengeKey, challengesOf, itemsOf, useGroups, useLibrary, useMe, useProgress, videoUrl, videosOf, type Item, type Library, type Path } from "../api";
import { PathArt } from "../art";
import { Journey } from "../Journey";
import { Servo, type Mood } from "../Servo";
import { ErrorText, Load, Meter, PathMeter, first, plural, useTitle } from "../ui";
import { GroupList } from "./Together";

export default function Progress() {
  useTitle("My progress");
  return <Load query={useLibrary()}>{(library) => <Overview library={library} />}</Load>;
}

const mood = (n: number): Mood => (n === 0 ? "nervous" : n < 20 ? "happy" : "dance");

/** A word about how it is going. Never about how little it is. */
function cheer(n: number, name: string): string {
  const you = name && `, ${name}`;
  if (n === 0) return `Fresh start${you}! Your robot is charged, polished and slightly nervous. Pick a path and tick something.`;
  if (n < 5) return `${plural(n, "thing")} finished${you}. Every Mars rover started with one turn of a wheel.`;
  if (n < 20) return `${n} things finished${you}. Your robot has started to look up to you.`;
  if (n < 60) return `${n} things finished${you}. People will soon be asking you for help. Act surprised.`;
  return `${n} things finished${you}. At this rate you’ll be making the tutorials.`;
}

function Overview({ library }: { library: Library }) {
  const { paths } = library;
  const me = useMe();
  const { list, done, toggle, error } = useProgress();
  const groups = useGroups().data?.mine ?? [];
  const items = new Map<string, Item>(paths.flatMap(itemsOf).reverse().map((x) => [x.key, x]));
  const finished = list.map((key) => items.get(key)).filter((x) => x !== undefined).reverse();
  const partly = [...items.values()].reverse().flatMap((x) => {
    const videos = x.tutorial && !done.has(x.key) ? videosOf(library, x.tutorial) : [];
    const watched = videos.filter((v) => done.has(videoUrl(v))).length;
    return watched ? [{ x, watched, of: videos.length }] : [];
  });
  // The path with the latest tick comes first. A shelf is no journey: nobody has to read all of it.
  const latest = (p: Path) => Math.max(-1, ...itemsOf(p).flatMap((x) => [x.key, ...(x.tutorial ? videosOf(library, x.tutorial).map(videoUrl) : [])]).map((k) => list.lastIndexOf(k)));
  const travelling = paths.filter((p) => !p.shelf && latest(p) >= 0).sort((a, b) => latest(b) - latest(a));
  const waiting = paths.filter((p) => !travelling.includes(p));
  const challenges = challengesOf(library);
  const solved = challenges.filter((x) => done.has(challengeKey(x.challenge)));
  const open = challenges.find((x) => !done.has(challengeKey(x.challenge)));
  const link = (x: Item) => `/paths/${x.path.slug}#${x.place}`;
  return (
    <>
      <div className="scene">
        <Servo mood={mood(finished.length + solved.length)} size={104} />
        <div>
          <h1>My progress</h1>
          {me.isSuccess && <p className="lead">{cheer(finished.length + solved.length, me.data ? first(me.data) : "")}</p>}
        </div>
      </div>
      {me.data === null && (
        <p>Your ticks live in this browser only, so clearing it would wipe out your glory. <Link to="/login">Sign in</Link> or <Link to="/register">create an account</Link> to keep them on every device.</p>
      )}
      <ErrorText error={error} />
      {travelling.length > 0 && <ul className="journeys">{travelling.map((p) => <Journey key={p.slug} path={p} library={library} list={list} />)}</ul>}
      {waiting.length > 0 && (
        <>
          <h2>{travelling.length ? "Roads you haven’t taken yet" : "Pick a road"}</h2>
          <ul className="roads">
            {waiting.map((p) => <li key={p.slug}><PathArt path={p} /><div><Link className="strong" to={`/paths/${p.slug}`}>{p.title}</Link><PathMeter path={p} done={done} /></div></li>)}
          </ul>
        </>
      )}
      <h2>Learning together</h2>
      {groups.length > 0 && <GroupList groups={groups} library={library} />}
      <p><Link to="/together">{groups.length ? "Find or start another group" : "Take a path with a few others"}</Link></p>
      {challenges.length > 0 && (
        <>
          <h2>Challenges</h2>
          <p><span className="path-meter"><Meter value={solved.length} of={challenges.length} label="Challenges solved" />{solved.length} of {challenges.length} solved</span></p>
          {solved.length > 0 && <p>{solved.map((x, i) => <span key={x.challenge.slug}>{i > 0 && ", "}<Link to={`/challenges/${x.challenge.slug}`}>{x.challenge.title}</Link></span>)}</p>}
          {open && <p>{solved.length ? "Next" : "Start with"}: <Link className="strong" to={`/challenges/${open.challenge.slug}`}>{open.challenge.title}</Link></p>}
        </>
      )}
      {partly.length > 0 && (
        <>
          <h2>Playlists you have started</h2>
          <ul className="progress">
            {partly.map(({ x, watched, of }) => (
              <li key={x.key}>
                <Link to={link(x)} state={{ play: true }}>{x.tutorial!.title}</Link>
                <span className="path-meter"><Meter value={watched} of={of} label={`${x.tutorial!.title} finished`} />{watched} of {of} videos</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2>Finished</h2>
      {finished.length ? (
        <ul className="finished">
          {finished.map((x) => {
            const title = x.project ? `Project: ${x.project.title}` : x.tutorial!.title;
            return (
              <li key={x.key}>
                <Link to={link(x)}>{title}</Link> <span className="muted">{x.tutorial?.source ?? x.path.title}</span>
                <button className="link" onClick={() => toggle(x.key, false)}>Not finished<span className="sr">: {title}</span></button>
              </li>
            );
          })}
        </ul>
      ) : <p>Nothing yet, but we believe in you. Tick “Finished” beside a tutorial, or “Built it” on a project, and it shows up here.</p>}
    </>
  );
}
