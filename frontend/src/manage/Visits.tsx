import { useState } from "react";
import { Link } from "react-router-dom";
import { tutorialsOf, useLibrary, useVisits, type Library, type Path, type Visits as Counted } from "../api";
import { tint } from "../art";
import { Load, day, dayOf, plural } from "../ui";

const PERIODS = [[7, "7 days"], [28, "4 weeks"], [91, "3 months"]] as const;
const PAGES = { home: "Home", start: "Where do I start?", tutorials: "All tutorials", challenges: "Challenges", gallery: "Gallery", together: "Learn together", progress: "My progress" };

export default function Visits() {
  const [days, setDays] = useState(28);
  return (
    <>
      <div className="heading">
        <h1>Visits</h1>
        <div className="rounds">{PERIODS.map(([n, name]) => <button key={n} aria-pressed={n === days} onClick={() => setDays(n)}>{name}</button>)}</div>
      </div>
      <p>A visit is one browser on one day. The site adds up what gets opened and keeps nothing about who did it, so somebody with a phone and a laptop counts as two. Instructors are left out.</p>
      <Load query={useLibrary()}>{(library) => <Load query={useVisits(days)}>{(v) => <Report v={v} library={library} />}</Load>}</Load>
    </>
  );
}

function Report({ v, library }: { v: Counted; library: Library }) {
  if (!v.since) return <p>Nothing has been counted yet. The first visitor will appear here a few seconds after they arrive.</p>;
  const n = (what: string) => v.counts[what] ?? 0;
  const visits = n("visit"), again = n("again");
  const paths = library.paths.map((path) => ({ path, opened: n(`path:${path.slug}`) })).sort((a, b) => b.opened - a.opened);
  const most = Math.max(1, ...paths.map((x) => x.opened));
  const titles = new Map(library.paths.flatMap((p) => tutorialsOf(p).map((t) => [t.url, { t, p }] as const)));
  const opened = Object.entries(v.counts).filter(([k]) => k.startsWith("open:")).map(([k, count]) => ({ found: titles.get(k.slice(5)), count })).filter((x) => x.found).sort((a, b) => b.count - a.count).slice(0, 10);
  return (
    <div className="visits">
      <dl className="figures">
        <div><dt>{visits === 1 ? "Visit" : "Visits"}</dt><dd>{visits.toLocaleString()}</dd></div>
        <div><dt>From people who came back</dt><dd>{again.toLocaleString()}</dd></div>
        <div><dt>New accounts</dt><dd>{v.accounts.toLocaleString()}</dd></div>
      </dl>
      <Days days={v.days} />
      {v.since > v.days[0].day && <p className="muted">Counting began on {day(`${v.since}T00:00`)}.</p>}

      <h2>Paths, and where people stop</h2>
      <p>Open a path to see its stages. A browser counts once for each stage, the first time somebody opens or ticks something in it.</p>
      {paths.map(({ path, opened }) => <Funnel key={path.slug} path={path} opened={opened} most={most} reached={[0, ...path.stages.map((_, i) => i + 1)].map((i) => n(`stage:${path.slug}/${i}`))} />)}

      <div className="two">
        <section>
          <h2>Challenges</h2>
          <table className="data">
            <thead><tr><th>Challenge</th><th className="num">Opened</th><th className="num">Tried</th><th className="num">Solved</th></tr></thead>
            <tbody>{[...library.challenges].sort((a, b) => n(`challenge:${b.slug}`) - n(`challenge:${a.slug}`)).map((c) => <tr key={c.slug}><td><Link to={`/challenges/${c.slug}`}>{c.title}</Link></td>{["challenge", "run", "solved"].map((w) => <td key={w} className="num">{n(`${w}:${c.slug}`)}</td>)}</tr>)}</tbody>
          </table>
        </section>
        <section>
          <h2>Other pages</h2>
          <table className="data">
            <thead><tr><th>Page</th><th className="num">Opened</th></tr></thead>
            <tbody>{Object.entries(PAGES).map(([key, name]) => [name, n(`page:${key}`)] as const).sort((a, b) => b[1] - a[1]).map(([name, count]) => <tr key={name}><td>{name}</td><td className="num">{count}</td></tr>)}</tbody>
          </table>
        </section>
      </div>
      <h2>Most opened tutorials</h2>
      {opened.length ? (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Tutorial</th><th>Path</th><th className="num">Opened</th></tr></thead>
            <tbody>{opened.map(({ found, count }) => <tr key={found!.t.url}><td>{found!.t.title} <span className="muted">{found!.t.source}</span></td><td>{found!.p.title}</td><td className="num">{count}</td></tr>)}</tbody>
          </table>
        </div>
      ) : <p>Nobody has opened one in this time.</p>}
    </div>
  );
}

/** A round number at or above n, for the top of the chart. */
function ceiling(n: number) {
  if (n <= 4) return 4;
  const ten = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 6, 8, 10].map((k) => k * ten).find((x) => x >= n)!;
}

const short = (iso: string) => dayOf(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function Days({ days }: { days: Counted["days"] }) {
  const [at, setAt] = useState<number | null>(null);
  const top = ceiling(Math.max(...days.map((d) => d.visits)));
  const each = Math.max(1, Math.ceil(days.length / 6));
  const shown = at === null ? null : days[at];
  return (
    <figure className="days">
      <figcaption>Visits per day</figcaption>
      <div className="plot" role="img" aria-label={`Visits per day, at most ${Math.max(...days.map((d) => d.visits))}. The numbers are in the table below.`} onPointerLeave={() => setAt(null)}>
        {[top, top / 2, 0].map((y) => <span key={y} className="grid" style={{ bottom: `${(100 * y) / top}%` }}><i>{y}</i></span>)}
        <div className="bars">
          {days.map((d, i) => <span key={d.day} className={i === at ? "on" : undefined} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}><b style={{ height: `${(100 * d.visits) / top}%` }} /></span>)}
        </div>
        {shown && <span className="tip" style={{ left: `${((at! + 0.5) / days.length) * 100}%`, "--at": at! / Math.max(1, days.length - 1) } as React.CSSProperties}>{short(shown.day)}<small>{plural(shown.visits, "visit")}, {shown.again} came back</small></span>}
      </div>
      <div className="dates" aria-hidden>{days.map((d, i) => ((days.length - 1 - i) % each === 0 ? <span key={d.day} style={{ left: `${((i + 0.5) / days.length) * 100}%` }}>{i === days.length - 1 ? "today" : short(d.day)}</span> : null))}</div>
      <details>
        <summary>The same as a table</summary>
        <div className="table-wrap tall"><table className="data">
          <thead><tr><th>Day</th><th className="num">Visits</th><th className="num">Came back</th></tr></thead>
          <tbody>{[...days].reverse().map((d) => <tr key={d.day}><td>{short(d.day)}</td><td className="num">{d.visits}</td><td className="num">{d.again}</td></tr>)}</tbody>
        </table></div>
      </details>
    </figure>
  );
}

const Bar = ({ n, of }: { n: number; of: number }) => <span className="bar-line" aria-hidden><span style={{ width: `${of ? Math.min(100, (100 * n) / of) : 0}%` }} /></span>;

/** reached: how many people opened the path for the first time, then how many started each stage. */
function Funnel({ path, opened, most, reached }: { path: Path; opened: number; most: number; reached: number[] }) {
  const drops = reached.slice(1).map((n, i) => reached[i] - n);
  const worst = drops.indexOf(Math.max(...drops));
  const scale = Math.max(1, ...reached);
  return (
    <details className="funnel" style={tint(path)}>
      <summary><span>{path.title}</span><Bar n={opened} of={most} /><span className="num">{opened}</span></summary>
      {reached[0] >= 10 && drops[worst] > 0 && <p>{worst === 0 ? "Most people who stop never open anything in it." : `Most people stop after stage ${worst}, “${path.stages[worst - 1].title}”.`}</p>}
      <ol>
        <li><span>Opened the path for the first time</span><Bar n={reached[0]} of={scale} /><span className="num">{reached[0]}</span></li>
        {path.stages.map((s, i) => <li key={i}><span>{i + 1}. {s.title}</span><Bar n={reached[i + 1]} of={scale} /><span className="num">{reached[i + 1]}</span></li>)}
      </ol>
    </details>
  );
}
