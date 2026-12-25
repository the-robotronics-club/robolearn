import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { isOurs, projectKey, projectsOf, tutorialsOf, type ApiError, type Cost, type Kind, type Path, type Tutorial } from "./api";
import { tint } from "./art";
import { Servo } from "./Servo";

export function useTitle(title?: string) {
  useEffect(() => {
    if (title) document.title = `${title} · RoboLearn`;
  }, [title]);
}

/** What we call someone: the first word of their name. */
export const first = (user: { display_name: string }) => user.display_name.split(/\s+/)[0];

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A title in the middle of a sentence. Names such as VLA keep their capitals. */
export const inside = (title: string) => title.charAt(0).toLowerCase() + title.slice(1);
export const KINDS: Record<Kind, string> = { video: "Video", playlist: "Playlist", course: "Course", guide: "Guide", exercise: "Exercise", book: "Book" };
export const COSTS: Record<Cost, string> = { free: "Free", signup: "Free with sign-up", trial: "First unit free", paid: "Paid" };

export function Notice({ kind = "info", children }: { kind?: "info" | "error"; children: ReactNode }) {
  return <div className={`notice ${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

export const ErrorText = ({ error }: { error: ApiError | null }) => (error ? <Notice kind="error">{error.message}</Notice> : null);

/** Loading and error states for a query, then its content. */
export function Load<T>({ query, children }: { query: UseQueryResult<T, ApiError>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) {
    return <Notice kind="error">{query.error.message} <button className="link" onClick={() => query.refetch()}>Try again</button></Notice>;
  }
  return <Loading />;
}

export const Loading = () => <p className="muted loading"><Servo mood="nervous" size={64} />Spinning up the motors…</p>;

export function Meter({ value, of, label }: { value: number; of: number; label: string }) {
  return (
    <span className="meter" role="img" aria-label={`${label}: ${value} of ${of}`}>
      <span style={{ width: `${of ? (100 * value) / of : 0}%` }} />
    </span>
  );
}

export const day = (at: string) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** A day such as 2026-12-25, without the time zone moving it. */
export const dayOf = (iso: string) => new Date(`${iso}T00:00`);

/** A link to pass on. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="copy">
      <input readOnly aria-label={label} value={value} onFocus={(e) => e.target.select()} />
      <button type="button" onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy"}</button>
    </span>
  );
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** bare: only the numbers, for places that draw the progress themselves. */
export function PathMeter({ path, done, bare }: { path: Path; done: Set<string>; bare?: boolean }) {
  const books = path.shelf ? tutorialsOf(path).filter((t) => t.kind === "book") : [];
  const groups = [
    { word: "book", keys: books.map((t) => t.url) },
    { word: path.shelf ? "course" : "tutorial", keys: tutorialsOf(path).filter((t) => !books.includes(t)).map((t) => t.url) },
    { word: "project", keys: projectsOf(path).map((p) => projectKey(path, p)) },
  ].filter((g) => g.keys.length > 0).map((g) => ({ ...g, n: g.keys.filter((k) => done.has(k)).length }));
  const value = groups.reduce((sum, g) => sum + g.n, 0);
  return (
    <span className="path-meter" style={tint(path)}>
      {!bare && value > 0 && <Meter value={value} of={groups.reduce((sum, g) => sum + g.keys.length, 0)} label={`${path.title} finished`} />}
      <span>{groups.map((g) => (value > 0 ? `${g.n} of ` : "") + plural(g.keys.length, g.word)).join(", ")}</span>
    </span>
  );
}

const ICONS: Record<Kind, ReactNode> = {
  video: <path d="M9 7l8 5-8 5z" />,
  playlist: <path d="M9 7l8 5-8 5z" />,
  exercise: <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />,
  course: <path d="M12 5l9 4-9 4-9-4zM3 13.5l9 4 9-4" />,
  guide: <path d="M6 4h9l3 3v13H6zM9 10h6M9 13h6M9 16h4" />,
  book: <path d="M12 6.5C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500v13" />,
};

/** A book, with its cover from Google Books. Without one, it gets a plain cover with its title. */
function BookCover({ t }: { t: Tutorial }) {
  const [failed, setFailed] = useState(false);
  const isbn = t.cover.match(/^isbn:(\d{13})$/)?.[1];
  return (
    <span className="cover book">
      {isbn && !failed
        ? <img src={`https://books.google.com/books/content?vid=ISBN${isbn}&printsec=frontcover&img=1&zoom=1&w=256`} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
        : <span className="drawn"><b>{t.title}</b><span>{t.source}</span></span>}
    </span>
  );
}

/** The picture for a tutorial: the video's own, the cover of a book, or a plain tile for everything else. */
export function Cover({ t, large }: { t: Tutorial; large?: boolean }) {
  const [size, setSize] = useState(large ? "sddefault" : "mqdefault");
  const [failed, setFailed] = useState(false);
  if (t.kind === "book") return <BookCover t={t} />;
  if (t.cover.startsWith("picture:")) return <span className="cover"><img src={`/api/pictures/${t.cover.slice(8)}`} alt="" loading={large ? "eager" : "lazy"} /></span>;
  if (t.cover && !t.cover.startsWith("isbn:") && !failed) {
    return (
      <span className="cover">
        <img src={`https://i.ytimg.com/vi/${t.cover}/${size}.jpg`} alt="" loading={large ? "eager" : "lazy"} referrerPolicy="no-referrer"
          onError={() => (size === "mqdefault" ? setFailed(true) : setSize("mqdefault"))} />
        {!isOurs(t) && <svg className="play" viewBox="0 0 24 24" aria-hidden>{ICONS.video}</svg>}
        {t.length && <span className="length">{t.length}</span>}
      </span>
    );
  }
  return <span className={`cover tile ${t.kind}`}><svg viewBox="0 0 24 24" aria-hidden>{ICONS[t.kind]}</svg><span>{t.source}</span></span>;
}
