import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, claimLocalProgress, useAction, type User } from "../api";
import { ErrorText, useTitle } from "../ui";

export default function Account({ mode }: { mode: "login" | "register" }) {
  const register = mode === "register";
  useTitle(register ? "Create account" : "Sign in");
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", password: "", display_name: "" });
  const send = useAction(
    async () => {
      const { username, password, display_name } = form;
      await api<User>(`/auth/${mode}`, { json: register ? { username, password, display_name } : { username, password } });
      await claimLocalProgress();
    },
    () => navigate("/"),
  );
  const field = (name: keyof typeof form) => ({
    value: form[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }),
  });
  return (
    <form className="narrow panel" onSubmit={(e: FormEvent) => { e.preventDefault(); send.mutate(undefined); }}>
      <h1>{register ? "Create account" : "Sign in"}</h1>
      <p>An account keeps your progress on every device. You can use the site without one.</p>
      <label className="field">
        Username
        <input {...field("username")} autoComplete="username" required autoFocus pattern={register ? "[A-Za-z0-9_\\-]{3,24}" : undefined} />
        {register && <small>3 to 24 letters, digits, hyphens or underscores</small>}
      </label>
      {register && <label className="field">Name<input {...field("display_name")} autoComplete="name" maxLength={60} /><small>Optional. Instructors see it.</small></label>}
      <label className="field">
        Password
        <input {...field("password")} type="password" required minLength={register ? 8 : undefined} autoComplete={register ? "new-password" : "current-password"} />
        {register && <small>At least 8 characters</small>}
      </label>
      <ErrorText error={send.error} />
      <button className="primary" disabled={send.isPending}>{register ? "Create account" : "Sign in"}</button>
      <p className="muted">
        {register ? <>Already have an account? <Link to="/login">Sign in</Link></> : <>New here? <Link to="/register">Create account</Link></>}
      </p>
    </form>
  );
}
