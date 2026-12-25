import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isOurs, useHelped, videoUrl, videosOf, youtubeId, type Library, type Progress, type Tutorial, type Video } from "./api";
import { ReportProblem } from "./Suggest";
import { count } from "./visits";
import { COSTS, Cover, ErrorText, KINDS, Meter, cap } from "./ui";

export function Player({ id, title, list }: { id: string; title: string; list?: boolean }) {
  return (
    <div className="player">
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${list ? `videoseries?list=${id}&` : `${id}?`}autoplay=1&rel=0`}
        title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

const playable = (t: Tutorial) => t.kind === "video" || t.kind === "playlist";
const YouTubeLink = ({ url }: { url: string }) => <a href={url} target="_blank" rel="noopener">Open on YouTube ↗</a>;

function clock(seconds: number) {
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return (parts[0] ? parts : parts.slice(1)).map((n, i) => (i ? String(n).padStart(2, "0") : n)).join(":");
}

/** A playlist: one video playing, the rest beside it, each with its own tick. Opens at the first unfinished one. */
function Playlist({ t, videos, progress, close }: { t: Tutorial; videos: Video[]; progress: Progress; close: () => void }) {
  const { toggle } = progress;
  const whole = progress.done.has(t.url);
  const seen = (v: Video) => whole || progress.done.has(videoUrl(v));
  const [current, setCurrent] = useState(() => (videos.find((v) => !seen(v)) ?? videos[0]).id);
  const at = Math.max(0, videos.findIndex((v) => v.id === current));
  const video = videos[at];
  const next = [...videos.slice(at + 1), ...videos.slice(0, at)].find((v) => !seen(v));
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const row = list.current?.children[at] as HTMLElement | undefined;
    if (list.current && row) list.current.scrollTop = row.offsetTop - list.current.clientHeight / 3;
  }, [at]);
  return (
    <div className="playlist">
      <div className="watching">
        {video.embed ? <Player key={video.id} id={video.id} title={video.title} /> : (
          <a className="player elsewhere" href={videoUrl(video)} target="_blank" rel="noopener">
            <img src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`} alt="" referrerPolicy="no-referrer" />
            <span>This video only plays on YouTube ↗</span>
          </a>
        )}
        <p className="now"><span className="muted">{at + 1} of {videos.length}</span> {video.title}</p>
        <div className="actions">
          <button className="primary" disabled={seen(video) && !next}
            onClick={() => { if (!seen(video)) toggle(videoUrl(video), true); if (next) setCurrent(next.id); }}>
            {!seen(video) ? (next ? "Finished, play next" : "Finished") : next ? "Play next unfinished" : "All finished"}
          </button>
          <YouTubeLink url={`${videoUrl(video)}&list=${youtubeId(t)}`} />
          <button className="link" onClick={close}>Close</button>
        </div>
      </div>
      <ol className="videos" ref={list} aria-label={`Videos in ${t.title}`}>
        {videos.map((v, i) => (
          <li key={v.id} className={v.id === current ? "current" : undefined}>
            <input type="checkbox" checked={seen(v)} aria-label={`Finished: ${v.title}`} onChange={(e) => toggle(videoUrl(v), e.target.checked)} />
            <button className="link" aria-current={v.id === current || undefined} onClick={() => setCurrent(v.id)}>{i + 1}. {v.title}</button>
            <span className="count">{clock(v.seconds)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function HelpedButton({ t, helped }: { t: Tutorial; helped: ReturnType<typeof useHelped> }) {
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const on = helped.mine.includes(t.url), n = helped.counts[t.url] ?? 0;
  const press = () => {
    if (helped.signedIn) helped.press({ url: t.url, on: !on });
    else navigate("/login", { state: { back: pathname + search + hash, why: "Sign in to say what helped you. It’s one vote each, even if you really, really liked it." } });
  };
  return (
    <button className="helped" aria-pressed={on} onClick={press}>
      <svg viewBox="0 0 24 24" aria-hidden><path d="M7 10.500v9.500H4v-9.500zM7 10.500l4-7c1.700 0 2.500 1.200 2.200 2.800L12.600 9.500H18c1.400 0 2.300 1.200 2 2.500l-1.300 6c-.3 1.200-1.200 2-2.400 2H7" /></svg>
      Helped me<span className="sr">: {t.title}</span>{n > 0 && <span className="n">{n}<span className="sr">{n === 1 ? " person" : " people"}</span></span>}
    </button>
  );
}

/** One tutorial. Videos and playlists play in place; everything else opens on its own site. */
export function TutorialRow({ t, library, progress, playing, play, where, id, here, best }: {
  t: Tutorial; library: Library; progress: Progress; playing: boolean; play: (url: string | null) => void; where?: ReactNode; id?: string; here?: boolean; best?: boolean;
}) {
  const done = progress.done.has(t.url);
  const videos = videosOf(library, t);
  const watched = videos.filter((v) => progress.done.has(videoUrl(v))).length;
  const facts = [...(isOurs(t) ? [`Written by ${t.source}`] : [KINDS[t.kind], t.source]), t.length, cap(t.level), t.cost !== "free" && COSTS[t.cost]].filter(Boolean);
  const name = useRef<HTMLElement>(null);
  const [reporting, setReporting] = useState(false);
  const helped = useHelped();
  const close = () => play(null);
  return (
    <li id={id} className={`tutorial${done ? " done" : ""}${here ? " here" : ""}`}>
      <div className="summary">
        <div aria-hidden className="cover-link" onClick={() => name.current?.click()}><Cover t={t} /></div>
        <div className="about">
          <h3>
            {playable(t)
              ? <button ref={name as React.Ref<HTMLButtonElement>} className="name" aria-expanded={playing} onClick={() => { play(playing ? null : t.url); if (!playing) count(`open:${t.url}`); }}>{t.title}</button>
              : isOurs(t) ? <Link ref={name as React.Ref<HTMLAnchorElement>} className="name" to={t.url}>{t.title}</Link>
              : <a ref={name as React.Ref<HTMLAnchorElement>} className="name" href={t.url} target="_blank" rel="noopener" onClick={() => count(`open:${t.url}`)}>{t.title}<span className="out" aria-label="(opens in a new tab)"> ↗</span></a>}
          </h3>
          <p className="facts">{best && <span className="best">Helped the most people here</span>}{facts.join(" · ")}</p>
          <p>{t.note}</p>
          {(t.tools.length > 0 || where) && <p className="facts">{t.tools.length > 0 && <>Uses {t.tools.join(", ")}</>}{t.tools.length > 0 && where && ". "}{where}</p>}
          {!done && watched > 0 && (
            <p className="part"><Meter value={watched} of={videos.length} label={`${t.title} finished`} />{watched} of {videos.length} videos finished</p>
          )}
        </div>
        <div className="marks">
          <label className="tick">
            <input type="checkbox" checked={done} onChange={(e) => progress.toggle(t.url, e.target.checked)} />
            <span>Finished<span className="sr">: {t.title}</span></span>
          </label>
          <HelpedButton t={t} helped={helped} />
          <button className="link" aria-expanded={reporting} onClick={() => setReporting(!reporting)}>Problem?<span className="sr"> Report one with {t.title}</span></button>
        </div>
      </div>
      <ErrorText error={helped.error} />
      {reporting && <ReportProblem t={t} close={() => setReporting(false)} />}
      {playing && playable(t) && (videos.length ? <Playlist t={t} videos={videos} progress={progress} close={close} /> : (
        <>
          <Player id={youtubeId(t)} title={t.title} list={t.kind === "playlist"} />
          <p className="under"><YouTubeLink url={t.url} /><button className="link" onClick={close}>Close video</button></p>
        </>
      ))}
    </li>
  );
}
