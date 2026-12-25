import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useHelped, useLibrary, useProgress, videosOf, type Library, type Path, type Tutorial } from "../api";
import { Scene } from "../Servo";
import { SuggestTutorial } from "../Suggest";
import { TutorialRow } from "../Tutorial";
import { ErrorText, KINDS, Load, cap, plural, useTitle } from "../ui";

export default function Tutorials() {
  useTitle("All tutorials");
  return <Load query={useLibrary()}>{(library) => <Search library={library} />}</Load>;
}

type Entry = { t: Tutorial; paths: Path[]; text: string };
const LEVELS = ["beginner", "intermediate", "advanced"];
const PAGE = 40;

/** Values by how often they appear, most common first. */
function common(values: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function Search({ library }: { library: Library }) {
  const [params, setParams] = useSearchParams();
  const [shown, setShown] = useState(PAGE);
  const [playing, play] = useState<string | null>(null);
  const progress = useProgress();
  const { counts } = useHelped();
  const entries = useMemo(() => {
    const byUrl = new Map<string, Entry>();
    for (const path of library.paths) {
      for (const stage of path.stages) {
        for (const t of stage.tutorials) {
          // Searching also looks at the titles of the videos inside a playlist.
          const entry = byUrl.get(t.url) ?? { t, paths: [], text: videosOf(library, t).map((v) => v.title.toLowerCase()).join(" ") };
          entry.paths.push(path);
          entry.text += ` ${t.title} ${t.source} ${t.note} ${t.tools.join(" ")} ${stage.title} ${path.title}`.toLowerCase();
          byUrl.set(t.url, entry);
        }
      }
    }
    return [...byUrl.values()];
  }, [library]);

  const get = (key: string) => params.get(key) ?? "";
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
    setShown(PAGE);
  };
  const words = get("q").toLowerCase().split(/\s+/).filter(Boolean);
  const found = entries.filter(({ t, paths, text }) =>
    words.every((w) => text.includes(w))
    && (!get("by") || t.source === get("by")) && (!get("kind") || t.kind === get("kind")) && (!get("tool") || t.tools.includes(get("tool")))
    && (!get("level") || t.level === get("level")) && (!get("path") || paths.some((p) => p.slug === get("path")))
    && (!get("free") || t.cost === "free" || t.cost === "signup"));

  if (get("top")) found.sort((a, b) => (counts[b.t.url] ?? 0) - (counts[a.t.url] ?? 0));

  const select = (key: string, label: string, options: [string, string][]) => (
    <label>{label}
      <select value={get(key)} onChange={(e) => set(key, e.target.value)}>
        <option value="">Any</option>
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </label>
  );
  const counted = (values: string[]) => common(values).map(([v, n]) => [v, `${v} (${n})`] as [string, string]);
  return (
    <>
      <div className="heading"><h1>All tutorials</h1><Link className="button" to="/write">Write one yourself</Link></div>
      <p>All {entries.length} of them, in one big heap. Use the filters, or you’ll still be scrolling at your graduation.</p>
      <div className="filters">
        <label className="grow">Search<input type="search" value={get("q")} onChange={(e) => set("q", e.target.value)} placeholder="Webots, landing, PID…" /></label>
        {select("path", "Path", library.paths.map((p) => [p.slug, p.title]))}
        {select("by", "Made by", counted(entries.filter((e) => e.t.kind !== "book").map((e) => e.t.source)))}
        {select("kind", "Type", Object.entries(KINDS))}
        {select("tool", "Uses", counted(entries.flatMap((e) => e.t.tools)))}
        {select("level", "Level", LEVELS.map((l) => [l, cap(l)]))}
        <label className="check"><input type="checkbox" checked={!!get("free")} onChange={(e) => set("free", e.target.checked ? "1" : "")} />Completely free</label>
        <label className="check"><input type="checkbox" checked={!!get("top")} onChange={(e) => set("top", e.target.checked ? "1" : "")} />Most helpful first</label>
      </div>
      <p className="muted" role="status">
        {plural(found.length, "result")}
        {params.size > 0 && <> <button className="link" onClick={() => setParams({}, { replace: true })}>Clear filters</button></>}
      </p>
      <ErrorText error={progress.error} />
      {!found.length && <Scene mood="shrug"><p>Nothing matches. Even Servo is shrugging, and that takes some doing without shoulders. Try fewer filters or another word.</p></Scene>}
      <ul className="tutorials">
        {found.slice(0, shown).map(({ t, paths }) => (
          <TutorialRow
            key={t.url} t={t} library={library} progress={progress} playing={playing === t.url} play={play}
            where={<>In {paths.map((p, i) => <span key={p.slug}>{i > 0 && ", "}<Link to={`/paths/${p.slug}`}>{p.title}</Link></span>)}</>}
          />
        ))}
      </ul>
      {found.length > shown && <button onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, found.length - shown)} more</button>}
      <SuggestTutorial />
    </>
  );
}
