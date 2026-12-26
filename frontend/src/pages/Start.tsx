import { useEffect, useRef, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { itemsOf, useLibrary, useProgress, type Item, type Library, type Path } from "../api";
import { PathArt, tint } from "../art";
import { Servo, type Mood } from "../Servo";
import { Cover, Load, inside, useTitle } from "../ui";

/** What each path is about, said by somebody who doesn't know its name yet. A new path is offered by its title. */
const WISHES: Record<string, string> = {
  drones: "Something that flies",
  "ground-robots": "Something that drives around",
  "robot-arms": "An arm that picks things up",
  rovers: "A rover that climbs over rocks",
  legged: "Something with legs",
  vision: "A robot that can see",
  navigation: "A robot that never gets lost",
  "robot-learning": "A robot that learns, and listens",
  swarms: "Lots of robots at once",
  industrial: "The giants in factories",
  microcontrollers: "Electronics I can touch",
};
const KNOW = {
  new: ["Nothing yet", "The terminal and I have never been introduced."],
  code: ["I can write some code", "Python, C, or copying from Stack Overflow with confidence."],
  ros: ["I’ve used ROS 2", "I source setup.bash more often than I call home."],
} as const;
const HAVE = {
  laptop: ["A laptop", "Which is all you need for most of this site."],
  boards: ["A laptop and some electronics", "An Arduino, an ESP32, or a drawer full of wires."],
  phone: ["Only a phone, for now", "Great for videos. Less great for Gazebo."],
} as const;
type Know = keyof typeof KNOW;
type Have = keyof typeof HAVE;

export default function Start() {
  useTitle("Where do I start?");
  return <Load query={useLibrary()}>{(library) => <Questions library={library} />}</Load>;
}

/** The answers are in the address, so the Back button works and nothing has to be stored. */
function Questions({ library }: { library: Library }) {
  const [params] = useSearchParams();
  const basics = library.paths.find((p) => p.slug === "foundations");
  const paths = library.paths.filter((p) => !p.shelf && p !== basics);
  const like = params.get("like"), know = params.get("know"), have = params.get("have");
  const wish = like === "any" ? like : paths.find((p) => p.slug === like)?.slug;
  const knows = know && know in KNOW ? (know as Know) : undefined;
  const has = have && have in HAVE ? (have as Have) : undefined;
  const step = !wish ? 1 : !knows ? 2 : !has ? 3 : 4;
  const to = (answers: Record<string, string>) => `/start?${new URLSearchParams(answers)}`;

  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  if (!paths.length) return <p>There are no paths yet, so start anywhere.</p>;

  const ask = (mood: Mood, title: string, back: string | null, children: ReactNode) => (
    <div className="start">
      <div className="scene">
        <Servo mood={mood} size={104} />
        <div>
          <p className="muted">Question {step} of 3{back !== null && <> · <Link to={back}>Back</Link></>}</p>
          <h1 ref={heading} tabIndex={-1}>{title}</h1>
        </div>
      </div>
      {children}
    </div>
  );
  if (step === 1) {
    return ask("nervous", "What would you like to build?", null, (
      <ul className="wishes">
        {paths.map((p) => <li key={p.slug}><PathArt path={p} /><Link to={to({ like: p.slug })}>{WISHES[p.slug] ?? p.title}</Link></li>)}
        <li className="any"><Servo mood="shrug" size={96} /><Link to={to({ like: "any" })}>No idea, surprise me</Link></li>
      </ul>
    ));
  }
  const choices = (all: Record<string, readonly [string, string]>, link: (key: string) => string) => (
    <ul className="choices">{Object.entries(all).map(([key, [title, note]]) => <li key={key}><Link to={link(key)}>{title}</Link><span>{note}</span></li>)}</ul>
  );
  if (step === 2) return ask("idle", "How much have you done before?", "/start", choices(KNOW, (know) => to({ like: wish!, know })));
  if (step === 3) return ask("happy", "What do you have with you?", to({ like: wish! }), choices(HAVE, (have) => to({ like: wish!, know: knows!, have })));

  const surprise = paths.find((p) => p.slug === (has === "boards" ? "microcontrollers" : "ground-robots")) ?? paths[0];
  const goal = paths.find((p) => p.slug === wish) ?? surprise;
  return <Route heading={heading} library={library} basics={basics} goal={goal} surprised={wish === "any"} knows={knows!} has={has!} />;
}

/** The first stage in which at least half of the tutorials use ROS 2, counted from 0, or -1. */
const needsRos = (path: Path) => path.stages.findIndex((s) => s.tutorials.length > 0 && s.tutorials.filter((t) => t.tools.includes("ROS 2")).length * 2 >= s.tutorials.length);

interface Leg { path: Path; stage: number; why: ReactNode }

function Route({ heading, library, basics, goal, surprised, knows, has }: {
  heading: React.Ref<HTMLHeadingElement>; library: Library; basics?: Path; goal: Path; surprised: boolean; knows: Know; has: Have;
}) {
  const { done } = useProgress();
  const ros = knows === "ros" ? -1 : needsRos(goal);
  const lesson = basics ? basics.stages.findIndex((s) => s.title.includes("ROS 2")) : -1;
  const taught = basics && ros >= 0 && lesson >= 0;
  const rosLink = taught && <Link to={`/paths/${basics.slug}#stage-${lesson + 1}`}>stage {lesson + 1} of {basics.title}</Link>;

  const legs: Leg[] = [];
  if (basics && knows === "new") {
    legs.push({ path: basics, stage: 0, why: <>Linux and Python first. It’s the vegetables, but every robot here is made of them. The stages “{basics.stages[0].title}”{basics.stages[1] && <> and “{basics.stages[1].title}”</>} are enough to get going. Come back for the rest when you need it.</> });
  } else if (taught && ros === 0) {
    legs.push({ path: basics, stage: lesson, why: <>{goal.title} uses ROS 2 from the first stage, so learn that first. You can skip everything before it.</> });
  }
  legs.push({
    path: goal, stage: 0,
    why: <>
      {surprised ? <>You said “surprise me”. Surprise! {goal.summary}</> : goal.summary}
      {taught && (ros > 0 ? <> From stage {ros + 1} on you’ll need ROS 2, which you learn in {rosLink}.</> : knows === "new" && <> It uses ROS 2 from the first stage, so do {rosLink} before you begin.</>)}
      {knows === "ros" && <> You know ROS 2 already, so skip whatever bores you. We won’t tell.</>}
    </>,
  });
  const boards = library.paths.find((p) => p.slug === "microcontrollers");
  if (has === "boards" && boards && goal !== boards) legs.push({ path: boards, stage: 0, why: "On the side, so that those boards get some exercise too. Take a stage whenever you’re tired of screens." });

  // The first thing they haven't finished yet. On a phone that has to be a video.
  const from = (leg: Leg) => itemsOf(leg.path).filter((x) => x.tutorial && !done.has(x.key) && Number(x.place.split("-")[0]) > leg.stage);
  const first: Item | undefined = legs.map(from).flatMap((all) => (has === "phone" ? all.find((x) => ["video", "playlist"].includes(x.tutorial!.kind)) : all[0]) ?? [])[0];
  const challenge = has !== "phone" && knows !== "new" ? library.challenges.find((c) => goal.stages.some((s) => s.challenge === c.slug)) : undefined;
  return (
    <div className="start">
      <div className="scene">
        <Servo mood="dance" size={104} />
        <div>
          <p className="muted">Your route · <Link to="/start">Start over</Link></p>
          <h1 ref={heading} tabIndex={-1}>{legs[0].path === goal ? `${goal.title} it is` : legs[0].stage > 0 ? `A little ROS 2, then ${inside(goal.title)}` : `${legs[0].path.title} first, then ${inside(goal.title)}`}</h1>
        </div>
      </div>
      <div className="route">
        <ol className="legs">
          {legs.map(({ path, stage, why }) => (
            <li key={path.slug} style={tint(path)}>
              <PathArt path={path} />
              <div><h2><Link to={`/paths/${path.slug}${stage ? `#stage-${stage + 1}` : ""}`}>{path.title}{stage > 0 && `, stage ${stage + 1}`}</Link></h2><p>{why}</p></div>
            </li>
          ))}
        </ol>
        <aside>
          {first && (
            <>
              <h2>Do this today</h2>
              <Link className="today" to={`/paths/${first.path.slug}#${first.place}`} state={{ play: true }}>
                <Cover t={first.tutorial!} large />
                <span className="caption">{first.tutorial!.title}<small>{first.tutorial!.source}</small></span>
              </Link>
            </>
          )}
          {has === "phone" && <p>Watch as much as you like on the phone. For the projects you’ll want a laptop, so start being nice to somebody who has one.</p>}
          {challenge && <p>Rather get your hands dirty? Solve <Link to={`/challenges/${challenge.slug}`}>{challenge.title}</Link>. It needs a few lines of Python and nothing to install.</p>}
          <p>Robots are easier with company. <Link to={`/together?path=${goal.slug}`}>Take this path with others</Link></p>
        </aside>
      </div>
    </div>
  );
}
