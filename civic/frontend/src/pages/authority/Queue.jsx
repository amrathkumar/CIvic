import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { ALL_STATUSES, PRIORITIES, PRIORITY_RANK } from "../../lib/constants";
import { fmtDate, useAsync } from "../../lib/hooks";
import { ErrorNote, Loading, PageHeader } from "../../components/Layout";
import { LevelBadge, StatusBadge } from "../../components/Badges";

const closed = (s) => s === "Resolved" || s === "Rejected";

export default function Queue() {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const [mine, setMine] = useState(false);
  const [err, setErr] = useState(null);
  const { data, error, loading, reload } = useAsync(() => api.complaints({ status, assigned_to_me: mine || undefined }), [status, mine]);
  const rows = [...(data || [])].sort((a, b) => closed(a.status) - closed(b.status) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.created_at.localeCompare(b.created_at));
  const act = async (id, body) => { setErr(null); try { await api.updateComplaint(id, body); reload(); } catch (x) { setErr(x); } };
  const count = (s) => (data || []).filter((c) => c.status === s).length;
  return (
    <>
      <PageHeader title="Ward queue">Complaints in your ward, highest priority first. Verify, prioritise and update repairs.</PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {["Submitted", "Verified", "In progress"].map((s) => <div key={s} className="card min-w-28 !py-2"><div className="text-2xl font-extrabold">{status ? "–" : count(s)}</div><div className="text-xs text-stone-600">{s}</div></div>)}
        <div className="ml-auto flex items-center gap-3">
          <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status"><option value="">All statuses</option>{ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Assigned to me ({user.name})</label>
        </div>
      </div>
      <ErrorNote error={error || err} />
      {loading ? <Loading /> : rows.length === 0 ? <div className="card text-center text-stone-600">Nothing here.</div> : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full"><thead className="border-b"><tr>{["#", "Damage", "Severity", "Priority", "Status", "Reported", "Assigned", ""].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y">{rows.map((c) => (
              <tr key={c.id}>
                <td className="td font-semibold">{c.id}</td>
                <td className="td">{c.damage_type}<div className="max-w-xs truncate text-xs text-stone-500">{c.description}</div></td>
                <td className="td"><LevelBadge level={c.severity} /></td>
                <td className="td"><select className="input !w-auto !py-1" value={c.priority} disabled={closed(c.status)} aria-label={`Priority for #${c.id}`} onChange={(e) => act(c.id, { priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></td>
                <td className="td"><StatusBadge status={c.status} /></td>
                <td className="td text-stone-600">{fmtDate(c.created_at)}</td>
                <td className="td text-stone-600">{c.assigned_to_name || "—"}</td>
                <td className="td whitespace-nowrap">
                  {c.status === "Submitted" && <button className="btn btn-accent !py-1 mr-2" onClick={() => act(c.id, { status: "Verified" })}>Verify</button>}
                  <Link className="btn btn-ghost !py-1" to={`/complaints/${c.id}`}>Open</Link>
                </td>
              </tr>))}</tbody></table>
        </div>
      )}
    </>
  );
}
