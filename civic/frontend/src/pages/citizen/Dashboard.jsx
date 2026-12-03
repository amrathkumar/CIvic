import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { fmtDate, useAsync } from "../../lib/hooks";
import { ErrorNote, Loading, PageHeader } from "../../components/Layout";
import { LevelBadge, StatusBadge } from "../../components/Badges";
import StatusTracker from "../../components/StatusTracker";

export default function Dashboard() {
  const { data, error, loading } = useAsync(() => api.complaints());
  const list = data || [];
  const done = list.filter((c) => c.status === "Resolved").length;
  const open = list.filter((c) => !["Resolved", "Rejected"].includes(c.status)).length;
  return (
    <>
      <PageHeader title="My reports">Track every road-damage report you have sent.</PageHeader>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        {[["Total", list.length], ["Open", open], ["Resolved", done]].map(([k, v]) => (
          <div key={k} className="card min-w-28"><div className="text-3xl font-extrabold">{v}</div><div className="text-sm text-stone-600">{k}</div></div>
        ))}
        <Link to="/citizen/report" className="btn btn-accent ml-auto">+ Report damage</Link>
      </div>
      <ErrorNote error={error} />
      {loading ? <Loading /> : list.length === 0 ? (
        <div className="card text-center text-stone-600">No reports yet. <Link className="font-semibold underline" to="/citizen/report">Report your first road damage.</Link></div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((c) => (
            <Link key={c.id} to={`/complaints/${c.id}`} className="card block hover:border-asphalt">
              <div className="flex items-start justify-between gap-2">
                <div><b>#{c.id} {c.damage_type}</b><div className="text-xs text-stone-500">{c.ward_name} · {fmtDate(c.created_at)}</div></div>
                <div className="flex flex-col items-end gap-1"><StatusBadge status={c.status} /><LevelBadge level={c.severity} label="Severity" /></div>
              </div>
              <p className="my-2 line-clamp-2 text-sm">{c.description}</p>
              <StatusTracker status={c.status} />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
