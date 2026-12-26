import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api, claimLocalProgress, itemsOf, questionLink, useAction, useLibrary, useMe, useMyQuestions, type Me } from "../api";
import { GoogleButton, WentWrong } from "../Google";
import { MyLessons } from "./Write";
import { ErrorText, Notice, day, first, plural, useTitle } from "../ui";

export default function MyAccount() {
  useTitle("My account");
  const me = useMe();
  const user = me.data;
  const navigate = useNavigate();
  const library = useLibrary().data;
  const questions = useMyQuestions(!!user).data ?? [];
  const signOut = useAction(() => api("/auth/logout", { method: "POST" }), () => navigate("/"));
  if (me.isPending) return null;
  if (!user) return signOut.isSuccess ? null : <Navigate to="/login" replace />;
  const items = library?.paths.flatMap(itemsOf) ?? [];
  return (
    <div className="my-account">
      <div className="heading"><h1>Hello, {first(user)}</h1><button disabled={signOut.isPending} onClick={() => signOut.mutate(undefined)}>Sign out</button></div>
      <p>You sign in {user.password ? `as ${user.username}` : "with Google"}. <Link to="/progress">Go and admire your progress</Link></p>
      <ErrorText error={signOut.error} />
      <MyLessons />
      {questions.length > 0 && (
        <>
          <h2>Your questions</h2>
          <ul className="finished">
            {questions.map((q) => {
              const x = items.find((p) => p.key === q.project);
              return x && (
                <li key={q.id}>
                  <Link to={questionLink(x, q.id)}>{q.body.length > 80 ? q.body.slice(0, 80) + "…" : q.body}</Link>{" "}
                  <span className="muted">{(x.tutorial ?? x.project!).title}, {day(q.at)}, {q.answers ? plural(q.answers, "answer") : "no answer yet, hang in there"}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {library?.google && <WithGoogle user={user} />}
      <ChangePassword user={user} />
    </div>
  );
}

function NewPassword({ value, set }: { value: string; set: (v: string) => void }) {
  return <label className="field">New password<input type="password" required minLength={8} maxLength={200} autoComplete="new-password" value={value} onChange={(e) => set(e.target.value)} /><small>At least 8 characters</small></label>;
}

function WithGoogle({ user }: { user: Me }) {
  const result = useSearchParams()[0].get("google") ?? "";
  const disconnect = useAction(() => api("/auth/google", { method: "DELETE" }));
  return (
    <section className="panel">
      <h2>Sign in with Google</h2>
      <WentWrong result={result} />
      {user.google ? (
        <>
          {result === "connected" && <Notice>Connected. From now on it’s one button and you’re in.</Notice>}
          <p>Your Google account opens this account. {user.password ? "Leaving the institute, or changing accounts? Disconnect it here." : "If you set a password below, you can also disconnect it."}</p>
          <ErrorText error={disconnect.error} />
          {user.password && <button disabled={disconnect.isPending} onClick={() => disconnect.mutate(undefined)}>Disconnect Google</button>}
        </>
      ) : (
        <>
          <p>Connect your Google account once, and never type your password here again. You keep your progress and your name.</p>
          <GoogleButton back="/account" />
        </>
      )}
    </section>
  );
}

function ChangePassword({ user }: { user: Me }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const send = useAction(() => api("/auth/password", { json: { current, password } }), () => { setCurrent(""); setPassword(""); });
  return (
    <form className="panel" onSubmit={(e: FormEvent) => { e.preventDefault(); send.mutate(undefined); }}>
      <h2>{user.password ? "Change password" : "Set a password"}</h2>
      {!user.password && <p>For the day when Google isn’t an option. Your username is <strong>{user.username}</strong>.</p>}
      <input type="text" autoComplete="username" value={user.username} readOnly hidden />
      {user.password && <label className="field">Current password<input type="password" required maxLength={200} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>}
      <NewPassword value={password} set={setPassword} />
      <ErrorText error={send.error} />
      {send.isSuccess && <Notice>Your new password works. Your other devices have been signed out.</Notice>}
      <button className="primary" disabled={send.isPending}>{user.password ? "Change password" : "Set password"}</button>
    </form>
  );
}

/** Where the link from an admin leads. The code is behind the #, so it is never sent along with the page's address. */
export function ResetPassword() {
  useTitle("New password");
  const navigate = useNavigate();
  const token = useLocation().hash.slice(1);
  const [password, setPassword] = useState("");
  const send = useAction(async () => { await api("/auth/reset", { json: { token, password } }); await claimLocalProgress(); }, () => navigate("/account", { replace: true }));
  if (!token) return <><h1>Half of this link is missing</h1><p>Copy the whole link that you were sent, right to the end, and open it again.</p></>;
  return (
    <form className="narrow panel" onSubmit={(e: FormEvent) => { e.preventDefault(); send.mutate(undefined); }}>
      <h1>Set a new password</h1>
      <p>Pick one that you’ll remember and nobody else will guess. So not “robot123”. You’ll be signed in straight away.</p>
      <NewPassword value={password} set={setPassword} />
      <ErrorText error={send.error} />
      <button className="primary" disabled={send.isPending}>Save it and sign in</button>
    </form>
  );
}
