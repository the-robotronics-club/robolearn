import { Link } from "react-router-dom";
import { itemsOf, useLibrary, useMe, useProgress, videoUrl, videosOf, type Item, type Library } from "../api";
import { ErrorText, Load, Meter, PathMeter, useTitle } from "../ui";

export default function Progress() {
  useTitle("My progress");
  return <Load query={useLibrary()}>{(library) => <Overview library={library} />}</Load>;
}

function Overview({ library }: { library: Library }) {
  const { paths } = library;
  const me = useMe();
  const { list, done, toggle, error } = useProgress();
  const items = new Map<string, Item>(paths.flatMap(itemsOf).reverse().map((x) => [x.key, x]));
  const finished = list.map((key) => items.get(key)).filter((x) => x !== undefined).reverse();
  const partly = [...items.values()].reverse().flatMap((x) => {
    const videos = x.tutorial && !done.has(x.key) ? videosOf(library, x.tutorial) : [];
    const watched = videos.filter((v) => done.has(videoUrl(v))).length;
    return watched ? [{ x, watched, of: videos.length }] : [];
  });
  const link = (x: Item) => `/paths/${x.path.slug}#${x.place}`;
  return (
    <>
      <h1>My progress</h1>
      {me.data ? <p>Signed in as {me.data.display_name}.</p> : me.isSuccess && (
        <p>Your ticks are saved in this browser only. <Link to="/login">Sign in</Link> or <Link to="/register">create an account</Link> to keep them on every device.</p>
      )}
      <ErrorText error={error} />
      <ul className="progress">
        {paths.map((p) => <li key={p.slug}><Link className="strong" to={`/paths/${p.slug}`}>{p.title}</Link><PathMeter path={p} done={done} /></li>)}
      </ul>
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
      ) : <p>Nothing yet. Tick “Finished” beside a tutorial, or “Built it” on a project, and it shows up here.</p>}
    </>
  );
}
