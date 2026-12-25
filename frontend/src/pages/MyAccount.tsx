import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { api, claimLocalProgress, itemsOf, questionLink, useAction, useLibrary, useMe, useMyQuestions } from "../api";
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
      <p>You sign in as {user.username}. <Link to="/progress">Go and admire your progress</Link></p>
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
      <ChangePassword username={user.username} />
    </div>
  );
}

function NewPassword({ value, set }: { value: string; set: (v: string) => void }) {
  return <label className="field">New password<input type="password" required minLength={8} maxLength={200} autoComplete="new-password" value={value} onChange={(e) => set(e.target.value)} /><small>At least 8 characters</small></label>;
}

function ChangePassword({ username }: { username: string }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const send = useAction(() => api("/auth/password", { json: { current, password } }), () => { setCurrent(""); setPassword(""); });
  return (
    <form className="panel" onSubmit={(e: FormEvent) => { e.preventDefault(); send.mutate(undefined); }}>
      <h2>Change password</h2>
      <input type="text" autoComplete="username" value={username} readOnly hidden />
      <label className="field">Current password<input type="password" required maxLength={200} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
      <NewPassword value={password} set={setPassword} />
      <ErrorText error={send.error} />
      {send.isSuccess && <Notice>Your password is changed. Your other devices have been signed out.</Notice>}
      <button className="primary" disabled={send.isPending}>Change password</button>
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
