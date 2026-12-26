import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useLibrary, useMe, useSentLessons, useSuggestions, useUnanswered } from "./api";
import { Celebrate } from "./Celebrate";
import { Scene } from "./Servo";
import { Loading } from "./ui";
import { countPage } from "./visits";
import Account from "./pages/Account";
import Challenges from "./pages/Challenges";
import Gallery from "./pages/Gallery";
import GroupPage from "./pages/Group";
import Home from "./pages/Home";
import MyAccount, { ResetPassword } from "./pages/MyAccount";
import PathPage from "./pages/PathPage";
import Progress from "./pages/Progress";
import ReadLesson from "./pages/ReadLesson";
import { Privacy, Terms } from "./pages/Rules";
import Start from "./pages/Start";
import Together from "./pages/Together";
import Tutorials from "./pages/Tutorials";
import Welcome from "./pages/Welcome";
import Write from "./pages/Write";

const CLUB = "The Robotronics Club, IIT Mandi";
const CLUB_URL = "https://github.com/the-robotronics-club";

const Manage = lazy(() => import("./manage/Manage"));
const Challenge = lazy(() => import("./pages/Challenge")); // brings the code editor along
const WriteLesson = lazy(() => import("./pages/WriteLesson"));

function ThemeButton() {
  const system = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? system);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      className="ghost" aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem("theme", next); } catch { /* private browsing */ }
        setTheme(next);
      }}
    >
      {theme === "dark" ? "☀" : "☾"}
    </button>
  );
}

const NAV: Record<string, ReactNode> = {
  paths: <><circle cx="6" cy="18" r="2.500" /><circle cx="18" cy="6" r="2.500" /><path d="M8.500 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.500" /></>,
  tutorials: <><rect x="3" y="5" width="18" height="14" rx="2.500" /><path d="M10 9.200v5.600l4.800-2.800z" /></>,
  shelf: <path d="M12 6.500C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500zM12 6.500v13" />,
  challenges: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.800 5l-3.600 14" />,
  gallery: <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 5.500H4.500c0 3 1.200 4.500 3.800 4.800M16 5.500h3.500c0 3-1.200 4.500-3.800 4.800M12 13v4M8.500 20h7M10 17h4v3h-4z" />,
  progress: <path d="M6 21V4M6 4.500c4-2 8 2 12.500 0v8.500c-4.500 2-8.500-2-12.500 0" />,
  manage: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5" />,
};

/** One entry of the menu. On a phone the menu is a bar at the bottom, with icons and short names. */
const Entry = ({ icon, name, short }: { icon: string; name: string; short: string }) => (
  <><svg viewBox="0 0 24 24" aria-hidden>{NAV[icon]}</svg><span className="long">{name}</span><span className="short">{short}</span></>
);

export default function App() {
  const library = useLibrary().data;
  const site = library?.site_name ?? "RoboLearn";
  const shelves = library?.paths.filter((p) => p.shelf) ?? [];
  const me = useMe();
  const { pathname, hash } = useLocation();
  const user = me.data;
  const staff = user && user.role !== "student";
  const waiting = (useSuggestions(!!staff).data?.length ?? 0) + (useUnanswered(!!staff).data?.length ?? 0) + (useSentLessons(!!staff).data?.length ?? 0);
  const inPaths = pathname === "/" || (pathname.startsWith("/paths/") && !shelves.some((p) => pathname === `/paths/${p.slug}`));

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
    if (pathname === "/") document.title = `${site} · ${CLUB}`;
  }, [pathname, hash, site]);
  useEffect(() => countPage(pathname), [pathname]);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site">
        <div className="bar">
          <Link to="/" className="brand"><img src="/icon.svg" alt="" width={30} height={30} /><span>{site}<small>{CLUB}</small></span></Link>
          <nav aria-label="Main">
            <Link to="/" className={inPaths ? "active" : undefined} aria-current={pathname === "/" ? "page" : undefined}><Entry icon="paths" name="Paths" short="Paths" /></Link>
            <NavLink to="/tutorials"><Entry icon="tutorials" name="All tutorials" short="Tutorials" /></NavLink>
            {shelves.map((p) => <NavLink key={p.slug} to={`/paths/${p.slug}`}><Entry icon="shelf" name={p.title} short={p.title.split(" ")[0]} /></NavLink>)}
            {!!library?.challenges.length && <NavLink to="/challenges"><Entry icon="challenges" name="Challenges" short="Solve" /></NavLink>}
            <NavLink to="/gallery"><Entry icon="gallery" name="Gallery" short="Gallery" /></NavLink>
            <NavLink to="/progress"><Entry icon="progress" name="My progress" short="Progress" /></NavLink>
            {staff && <NavLink to="/manage"><Entry icon="manage" name="Manage" short="Manage" />{waiting > 0 && <span className="badge" title={`${waiting} waiting`}>{waiting}</span>}</NavLink>}
          </nav>
          <div className="account">
            <ThemeButton />
            {user
              ? <Link className="who" to="/account" title="My account">{user.display_name}</Link>
              : me.isSuccess && <Link className="button" to="/login">Sign in</Link>}
          </div>
        </div>
      </header>
      <main id="main">
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/paths/:slug" element={<PathPage key={pathname} />} />
            <Route path="/tutorials" element={<Tutorials />} />
            <Route path="/tutorials/:code" element={<ReadLesson key={pathname} />} />
            <Route path="/write" element={<Write />} />
            <Route path="/write/:code" element={<WriteLesson key={pathname} />} />
            <Route path="/challenges" element={<Challenges />} />
            <Route path="/challenges/:slug" element={<Challenge />} />
            <Route path="/start" element={<Start />} />
            <Route path="/together" element={<Together />} />
            <Route path="/together/:code" element={<GroupPage key={pathname} />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/gallery" element={<Gallery />} />
            <Route path="/account" element={<MyAccount />} />
            <Route path="/reset" element={<ResetPassword />} />
            <Route path="/login" element={<Account mode="login" />} />
            <Route path="/register" element={<Account mode="register" />} />
            <Route path="/welcome" element={<Welcome />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/manage/*" element={me.isPending ? null : staff ? <Manage /> : <Navigate to="/login" />} />
            <Route path="*" element={<Scene mood="lost"><h1>You found a page that isn’t there</h1><p>It wandered off, and Servo is holding the map upside down. <Link to="/">Take me back to the paths</Link></p></Scene>} />
          </Routes>
        </Suspense>
      </main>
      <footer className="site">
        <div>
          <img src="/club.png" alt="" width={48} height={48} />
          <p>
            <strong>{site} is a project of <a href={CLUB_URL}>{CLUB}</a>.</strong><br />
            The tutorials belong to the people who made them. The jokes are our own fault. We count how often pages are opened, not who opens them. <Link to="/privacy">Privacy</Link>, <Link to="/terms">terms</Link>, <a href={`${CLUB_URL}/robolearn`}>source code</a> under the <a href={`${CLUB_URL}/robolearn/blob/main/LICENSE`}>MIT licence</a>
          </p>
        </div>
      </footer>
      <Celebrate />
    </>
  );
}
