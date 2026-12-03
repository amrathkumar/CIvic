import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ROLE_HOME } from "../lib/constants";
import { ErrorNote } from "../components/Layout";

function Shell({ title, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-4 text-center text-3xl font-extrabold tracking-wide"><span className="mr-2 bg-marking px-2">C</span>CIVIC</div>
        <div className="card"><h1 className="text-xl font-extrabold">{title}</h1>{children}</div>
      </div>
    </div>
  );
}

export function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ username: "", password: "" });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { nav(ROLE_HOME[(await login(f.username.trim(), f.password)).role]); }
    catch (x) { setErr(x); } finally { setBusy(false); }
  };
  return (
    <Shell title="Sign in">
      <p className="text-sm text-stone-600">Citizens, ward officials and administrators sign in here. Your account decides which portal opens.</p>
      <form onSubmit={submit}>
        <label className="label" htmlFor="u">Username</label>
        <input id="u" className="input" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required />
        <label className="label" htmlFor="p">Password</label>
        <input id="p" type="password" className="input" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        <ErrorNote error={err} />
        <button className="btn btn-primary mt-4 w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="mt-4 text-sm">New citizen? <Link className="font-semibold underline" to="/register">Create an account</Link></p>
      <p className="mt-1 text-xs text-stone-500">Official and administrator accounts are created by an administrator.</p>
    </Shell>
  );
}

export function Register() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: "", username: "", password: "" });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api.register(f.name.trim(), f.username.trim().toLowerCase(), f.password); await login(f.username.trim(), f.password); nav("/citizen"); }
    catch (x) { setErr(x); } finally { setBusy(false); }
  };
  return (
    <Shell title="Create a citizen account">
      <form onSubmit={submit}>
        <label className="label" htmlFor="n">Full name</label>
        <input id="n" className="input" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} minLength={2} required />
        <label className="label" htmlFor="u">Username</label>
        <input id="u" className="input" autoComplete="username" pattern="[A-Za-z0-9_.\-]{3,32}" title="3-32 letters, numbers, dot, dash or underscore" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required />
        <label className="label" htmlFor="p">Password (8+ characters)</label>
        <input id="p" type="password" className="input" autoComplete="new-password" minLength={8} maxLength={72} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        <ErrorNote error={err} />
        <button className="btn btn-primary mt-4 w-full" disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
      </form>
      <p className="mt-4 text-sm">Already registered? <Link className="font-semibold underline" to="/login">Sign in</Link></p>
    </Shell>
  );
}
