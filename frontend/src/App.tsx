import { Suspense, lazy, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { api, useAction, useLibrary, useMe } from "./api";
import Account from "./pages/Account";
import Home from "./pages/Home";
import PathPage from "./pages/PathPage";
import Progress from "./pages/Progress";
import Tutorials from "./pages/Tutorials";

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
  const site = useLibrary().data?.site_name ?? "RoboLearn";
  const me = useMe();
  const { pathname, hash } = useLocation();
  const signOut = useAction(() => api("/auth/logout", { method: "POST" }));
  const user = me.data;
  const staff = user && user.role !== "student";

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
    if (pathname === "/") document.title = site;
  }, [pathname, hash, site]);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site">
        <div className="bar">
          <Link to="/" className="brand"><img src="/icon.svg" alt="" width={26} height={26} />{site}</Link>
          <nav aria-label="Main">
            <Link to="/" className={pathname === "/" || pathname.startsWith("/paths/") ? "active" : undefined} aria-current={pathname === "/" ? "page" : undefined}>Paths</Link>
            <NavLink to="/tutorials">All tutorials</NavLink>
            <NavLink to="/progress">My progress</NavLink>
            {staff && <NavLink to="/manage">Manage</NavLink>}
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
    </>
  );
}
