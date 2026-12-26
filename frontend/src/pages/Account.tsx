import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api, claimLocalProgress, events, useAction, useLibrary, type User } from "../api";
import { GoogleButton, WentWrong } from "../Google";
import { Servo } from "../Servo";
import { ErrorText, Loading, first, useTitle } from "../ui";

export default function Account({ mode }: { mode: "login" | "register" }) {
  const register = mode === "register";
  useTitle(register ? "Create account" : "Sign in");
  const navigate = useNavigate();
  // Where they were, when a button there sent them here.
  const state: { back?: string; why?: string } = useLocation().state ?? {};
  const result = useSearchParams()[0].get("google") ?? "";
  const library = useLibrary();
  const google = library.data?.google;
  const [form, setForm] = useState({ username: "", password: "", display_name: "" });
  const [away, lookAway] = useState(false);
  const send = useAction(
    async () => {
      const { username, password, display_name } = form;
      const user = await api<User>(`/auth/${mode}`, { json: register ? { username, password, display_name } : { username, password } });
      await claimLocalProgress();
      return user;
    },
    (user) => {
      navigate(state.back ?? "/");
      events.dispatchEvent(new CustomEvent("hello", { detail: { name: first(user), fresh: register } }));
    },
  );
  const field = (name: keyof typeof form) => ({
    value: form[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  });
  if (library.isPending) return <Loading />; // or the Google button would push everything down when it arrives
  return (
    <form className="narrow panel hosted" onSubmit={(e: FormEvent) => { e.preventDefault(); send.mutate(undefined); }}
      onFocus={(e) => lookAway((e.target as Element).getAttribute("type") === "password")} onBlur={() => lookAway(false)}>
      <Servo mood={away ? "away" : "idle"} size={104} />
      <h1>{register ? "Create account" : "Sign in"}</h1>
      <p>{state.why ?? "An account remembers your progress on every device, so you don’t have to. You can use the site without one too. We won’t sulk."}</p>
      <WentWrong result={result} />
      {google && (
        <>
          <GoogleButton back={state.back ?? "/"} />
          <p><small>Nothing to remember. Google gives us your name, and never your email address.</small></p>
          <p className="or">or with a password</p>
        </>
      )}
      <label className="field">
        Username
        <input {...field("username")} autoComplete="username" required autoFocus={!google} pattern={register ? "[A-Za-z0-9_\\-]{3,24}" : undefined} />
        {register && <small>3 to 24 letters, digits, hyphens or underscores</small>}
      </label>
      {register && <label className="field">Name<input {...field("display_name")} autoComplete="name" maxLength={60} /><small>Optional, but it’s what we’ll call you. Everyone sees it beside what you ask or share. Without it, they see your username.</small></label>}
      <label className="field">
        Password
        <input {...field("password")} type="password" required minLength={register ? 8 : undefined} autoComplete={register ? "new-password" : "current-password"} />
        {register && <small>At least 8 characters</small>}
      </label>
      <ErrorText error={send.error} />
      <button className="primary" disabled={send.isPending}>{register ? "Create account" : "Sign in"}</button>
      <p className="muted">
        {register ? <>Already have an account? <Link to="/login" state={state}>Sign in</Link></> : <>New here? <Link to="/register" state={state}>Create account</Link></>}
      </p>
      {!register && <p className="muted">Forgotten your password? It happens to the best of us. Ask an admin of the club for a link to set a new one.</p>}
    </form>
  );
}
