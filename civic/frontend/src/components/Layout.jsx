import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { ROLE_LABEL } from "../lib/constants";
import { useAuth } from "../lib/auth";
import NotificationBell from "./NotificationBell";

const NAV = {
  citizen: [["/citizen", "My reports", true], ["/citizen/report", "Report damage"], ["/citizen/map", "Map"]],
  authority: [["/authority", "Ward queue", true], ["/authority/map", "Ward map"]],
  admin: [["/admin", "Overview", true], ["/admin/complaints", "Complaints"], ["/admin/officials", "Officials"], ["/admin/map", "Map"]],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  return (
    <div className="min-h-screen">
      <header className="border-b-4 border-marking bg-asphalt text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-6">
            <span className="text-xl font-extrabold tracking-wide"><span className="mr-1.5 bg-marking px-1.5 text-asphalt">C</span>CIVIC</span>
            <nav className="flex flex-wrap gap-1" aria-label="Main">
              {NAV[user.role].map(([to, label, end]) => (
                <NavLink key={to} to={to} end={end}
                  className={({ isActive }) => `rounded px-3 py-1.5 text-sm ${isActive ? "bg-white/15 font-semibold" : "hover:bg-white/10"}`}>{label}</NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <NotificationBell />
            <span className="hidden sm:inline text-white/70">{user.name} · {ROLE_LABEL[user.role]}</span>
            <button className="btn btn-ghost !py-1 !text-asphalt" onClick={() => { logout(); nav("/login"); }}>Sign out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6"><Outlet /></main>
    </div>
  );
}

export const PageHeader = ({ title, children }) => (
  <div className="mb-5"><h1 className="text-2xl font-extrabold">{title}</h1>{children && <p className="text-stone-600">{children}</p>}</div>
);
export const ErrorNote = ({ error }) => error ? <p role="alert" className="my-2 rounded bg-red-50 p-2 text-sm text-red-800">{error.message || String(error)}</p> : null;
export const Loading = () => <p className="py-6 text-stone-500">Loading…</p>;
