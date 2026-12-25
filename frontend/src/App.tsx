import { Suspense, lazy, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { api, useAction, useLibrary, useMe, useSuggestions } from "./api";
import Account from "./pages/Account";
import Home from "./pages/Home";
import PathPage from "./pages/PathPage";
import Progress from "./pages/Progress";
import Tutorials from "./pages/Tutorials";

const CLUB = "The Robotronics Club, IIT Mandi";
const CLUB_URL = "https://github.com/the-robotronics-club";

const Manage = lazy(() => import("./manage/Manage"));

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

export default function App() {
  const library = useLibrary().data;
  const site = library?.site_name ?? "RoboLearn";
  const shelves = library?.paths.filter((p) => p.shelf) ?? [];
  const me = useMe();
  const { pathname, hash } = useLocation();
  const signOut = useAction(() => api("/auth/logout", { method: "POST" }));
  const user = me.data;
  const staff = user && user.role !== "student";
  const waiting = useSuggestions(!!staff).data?.length ?? 0;
  const inPaths = pathname === "/" || (pathname.startsWith("/paths/") && !shelves.some((p) => pathname === `/paths/${p.slug}`));

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
    if (pathname === "/") document.title = `${site} · ${CLUB}`;
  }, [pathname, hash, site]);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site">
        <div className="bar">
          <Link to="/" className="brand"><img src="/icon.svg" alt="" width={30} height={30} /><span>{site}<small>{CLUB}</small></span></Link>
          <nav aria-label="Main">
            <Link to="/" className={inPaths ? "active" : undefined} aria-current={pathname === "/" ? "page" : undefined}>Paths</Link>
            <NavLink to="/tutorials">All tutorials</NavLink>
            {shelves.map((p) => <NavLink key={p.slug} to={`/paths/${p.slug}`}>{p.title}</NavLink>)}
            <NavLink to="/progress">My progress</NavLink>
            {staff && <NavLink to="/manage">Manage{waiting > 0 && <span className="badge" title={`${waiting} waiting`}>{waiting}</span>}</NavLink>}
          </nav>
          <div className="account">
            <ThemeButton />
            {user
              ? <button className="ghost" title={`Signed in as ${user.display_name}`} onClick={() => signOut.mutate(undefined)}>Sign out</button>
              : me.isSuccess && <Link className="button" to="/login">Sign in</Link>}
          </div>
        </div>
      </header>
      <main id="main">
        <Suspense fallback={<p className="muted loading">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/paths/:slug" element={<PathPage key={pathname} />} />
            <Route path="/tutorials" element={<Tutorials />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/login" element={<Account mode="login" />} />
            <Route path="/register" element={<Account mode="register" />} />
            <Route path="/manage/*" element={me.isPending ? null : staff ? <Manage /> : <Navigate to="/login" />} />
            <Route path="*" element={<><h1>Page not found</h1><p><Link to="/">See all paths</Link></p></>} />
          </Routes>
        </Suspense>
      </main>
      <footer className="site">
        <div>
          <img src="/club.png" alt="" width={48} height={48} />
          <p>
            <strong>{site} is a project of <a href={CLUB_URL}>{CLUB}</a>.</strong><br />
            The tutorials belong to the people who made them. <a href={`${CLUB_URL}/robolearn`}>Source code</a>
          </p>
        </div>
      </footer>
    </>
  );
}
