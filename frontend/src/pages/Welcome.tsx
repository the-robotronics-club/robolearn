import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, api, claimLocalProgress, events, useAction, useMe } from "../api";
import { whereWeWere } from "../Google";
import { Servo } from "../Servo";
import { ErrorText, Loading, Notice, first, useTitle } from "../ui";

const NEWCOMER = ["newcomer"];

/** Where Google sends people back to. Whoever has an account goes on at once; the others choose a name, or connect their old account. */
export default function Welcome() {
  useTitle("Welcome");
  const navigate = useNavigate();
  const client = useQueryClient();
  const me = useMe();
  const user = me.data;
  const newcomer = useQuery<{ name: string }, ApiError>({ queryKey: NEWCOMER, queryFn: () => api("/auth/google/new"), enabled: me.isSuccess && !user, retry: false, staleTime: Infinity, gcTime: 0 });
  const [name, setName] = useState<string>();
  const [old, setOld] = useState(false);
  const [login, setLogin] = useState({ username: "", password: "" });
  const fresh = useRef(false), leaving = useRef(false);

  useEffect(() => {
    if (!user || leaving.current) return;
    leaving.current = true;
    claimLocalProgress().catch(() => {}).then(() => client.invalidateQueries()).then(() => {
      navigate(whereWeWere(), { replace: true });
      events.dispatchEvent(new CustomEvent("hello", { detail: { name: first(user), fresh: fresh.current } }));
    });
  }, [user, client, navigate]);

  const register = useAction(async () => {
    await api("/auth/google/new", { json: { display_name: name ?? newcomer.data?.name ?? "" } });
    fresh.current = true;
  }, undefined, NEWCOMER);
  const connect = useAction(async () => {
    await api("/auth/login", { json: login });
    try {
      await api("/auth/google/connect", { method: "POST" });
    } catch (error) {
      await api("/auth/logout", { method: "POST" });
      throw error;
    }
  }, undefined, NEWCOMER);

  if (newcomer.error && !user) return <div className="narrow panel"><h1>Almost</h1><p>{newcomer.error.message}</p><Link className="button primary" to="/login">Sign in</Link></div>;
  if (user || !newcomer.data) return <Loading />;
  const field = (key: keyof typeof login) => ({ value: login[key], required: true, onChange: (e: { target: { value: string } }) => setLogin({ ...login, [key]: e.target.value }) });
  return (
    <form key={String(old)} className="narrow panel hosted" onSubmit={(e: FormEvent) => { e.preventDefault(); (old ? connect : register).mutate(undefined); }}>
      <Servo mood="idle" size={104} />
      {old ? (
        <>
          <h1>Connect your account</h1>
          <p>Sign in the old way one last time. After this, the Google button opens the same account, with all your progress.</p>
          <label className="field">Username<input {...field("username")} autoComplete="username" autoFocus /></label>
          <label className="field">Password<input {...field("password")} type="password" autoComplete="current-password" /></label>
          <ErrorText error={connect.error} />
          <button className="primary" disabled={connect.isPending}>Sign in and connect</button>
          <p className="muted"><button type="button" className="link" onClick={() => setOld(false)}>I’m new here after all</button></p>
        </>
      ) : (
        <>
          <h1>What should we call you?</h1>
          <p>We only ask once. Everyone sees this name beside what you ask or share.</p>
          <label className="field">Name<input value={name ?? newcomer.data.name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} autoFocus /></label>
          <ErrorText error={register.error} />
          <button className="primary" disabled={register.isPending}>That’s me</button>
          <Notice>Already have an account here? <button type="button" className="link" onClick={() => setOld(true)}>Connect it to Google</button> and keep your progress.</Notice>
        </>
      )}
    </form>
  );
}
