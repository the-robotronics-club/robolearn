import { useState } from "react";
import { Link } from "react-router-dom";
import { challengeKey, challengesOf, itemsOf, nextUp, tutorialsOf, useGroups, useLibrary, useMe, useProgress, videoUrl, videosOf, youtubeId, type Library, type Path } from "../api";
import { PathArt } from "../art";
import { Servo } from "../Servo";
import { Player } from "../Tutorial";
import { Cover, Load, PathMeter, first as firstName, inside, plural } from "../ui";
import { GroupList } from "./Together";

export default function Home() {
  return <Load query={useLibrary()}>{(library) => <Paths library={library} />}</Load>;
}

function Paths({ library }: { library: Library }) {
  const paths = library.paths.filter((p) => !p.shelf);
  const shelves = library.paths.filter((p) => p.shelf);
  const { done, list } = useProgress();
  const user = useMe().data;
  const groups = useGroups().data;
  const [playing, setPlaying] = useState(false);
  const [first] = paths;
  if (!first) return <><h1>No paths yet</h1><p>Add one on the Manage page, or put a file in content/paths.</p></>;
  const opener = tutorialsOf(first).find((t) => t.kind === "video");
  // The path with the latest tick comes first.
  const latest = (p: Path) => Math.max(...itemsOf(p).flatMap((x) => [x.key, ...(x.tutorial ? videosOf(library, x.tutorial).map(videoUrl) : [])]).map((k) => list.lastIndexOf(k)));
  const started = paths.map((p) => ({ p, at: latest(p) })).filter((x) => x.at >= 0).sort((a, b) => b.at - a.at).map((x) => x.p);
  return (
    <>
      <section className="opening">
        <div>
          <h1>Your robot won’t build itself. Yet.</h1>
          <p>That’s where you come in{user && `, ${firstName(user)}`}. We’ve collected the best videos, courses and exercises from The Construct, JdeRobot, YouTube and the people behind the tools, and put them in an order that makes sense. You build something after every step. Most of it is free, so you’re running out of excuses.</p>
          <p className="actions">
            <Link className="button primary" to={`/paths/${first.slug}`}>Start with {inside(first.title)}</Link>
            <Link to="/start">Not sure where to start? Answer three questions</Link>
          </p>
        </div>
        {opener && (playing ? <Player id={youtubeId(opener)} title={opener.title} /> : (
          <button className="opener" onClick={() => setPlaying(true)}>
            <Cover t={opener} large />
            <span className="caption">{opener.title}<small>{opener.source}</small></span>
          </button>
        ))}
      </section>
      {started.length > 0 && (
        <section>
          <h2 className="with-servo"><Servo mood="happy" size={58} />Welcome back{user ? `, ${firstName(user)}` : ""}. Now, where were we?</h2>
          <ul className="next">{started.slice(0, 3).map((p) => <Next key={p.slug} path={p} library={library} list={list} />)}</ul>
        </section>
      )}
      {!!groups?.mine.length && (
        <section>
          <h2>Learning together</h2>
          <GroupList groups={groups.mine} library={library} />
        </section>
      )}
      <h2>So, what do you want to build?</h2>
      <ul className="paths">
        {paths.map((p) => (
          <li key={p.slug}>
            <PathArt path={p} />
            <h3><Link to={`/paths/${p.slug}`}>{p.title}</Link></h3>
            <p>{p.summary}</p>
            <PathMeter path={p} done={done} />
          </li>
        ))}
      </ul>
      <section className="shelf">
        <h2><Link to="/together">Learn together</Link></h2>
        <p>Take a path with a few others, at the same pace. You’ll see how everyone is getting on, and you’ll have somebody to blame when the rover hits the wall. {groups && groups.others.some((g) => g.open)
          ? <Link to="/together">See who is looking for company</Link> : <Link to="/together">Start a group</Link>}</p>
      </section>
      {library.challenges.length > 0 && (
        <section className="shelf">
          <h2><Link to="/challenges">Challenges</Link></h2>
          <p>{plural(library.challenges.length, "small robot")} with {library.challenges.length === 1 ? "a small problem" : "small problems"}. Write a few lines of Python, watch what the robot makes of them, and the site tells you whether it worked.</p>
          <ul>{challengesOf(library).map(({ challenge: c }) => <li key={c.slug}><Link to={`/challenges/${c.slug}`}>{c.title}</Link>{done.has(challengeKey(c)) && <span className="solved">Solved</span>}</li>)}</ul>
        </section>
      )}
      {shelves.map((p) => (
        <section key={p.slug} className="shelf">
          <h2>{p.title}</h2>
          <p>{p.summary}</p>
          <ul>{p.stages.map((s, i) => <li key={i}><Link to={`/paths/${p.slug}#stage-${i + 1}`}>{s.title}</Link></li>)}</ul>
          <PathMeter path={p} done={done} />
        </section>
      ))}
    </>
  );
}

function Next({ path, library, list }: { path: Path; library: Library; list: string[] }) {
  const done = new Set(list);
  const next = nextUp(library, path, list);
  const videos = next?.tutorial ? videosOf(library, next.tutorial) : [];
  const at = videos.findIndex((v) => !done.has(videoUrl(v)));
  return (
    <li>
      <span className="muted">{path.title}</span>
      {next ? (
        <Link className="strong" to={`/paths/${path.slug}#${next.place}`} state={{ play: true }}>
          {next.project ? `Project: ${next.project.title}` : next.tutorial!.title}
        </Link>
      ) : <span className="strong">All finished. Show-off.</span>}
      {at > 0 && <span>Video {at + 1} of {videos.length}: {videos[at].title}</span>}
      <PathMeter path={path} done={done} />
    </li>
  );
}
