import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { ALL_STATUSES } from "../../lib/constants";
import { fmtDate, useAsync, useWards } from "../../lib/hooks";
import { ErrorNote, Loading, PageHeader } from "../../components/Layout";
import { LevelBadge, StatusBadge } from "../../components/Badges";

export default function AdminComplaints() {
  const { list: wards } = useWards();
  const [status, setStatus] = useState("");
  const [ward, setWard] = useState("");
  const { data, error, loading } = useAsync(() => api.complaints({ status, ward_id: ward, limit: 200 }), [status, ward]);
  return (
    <>
      <PageHeader title="All complaints">Open a complaint to move it to another ward or assign an official.</PageHeader>
      <div className="mb-3 flex flex-wrap gap-3">
        <select className="input !w-auto" value={ward} onChange={(e) => setWard(e.target.value)} aria-label="Filter by ward"><option value="">All wards</option>{wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status"><option value="">All statuses</option>{ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      <ErrorNote error={error} />
      {loading ? <Loading /> : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full"><thead className="border-b"><tr>{["#", "Damage", "Severity", "Priority", "Status", "Ward", "Assigned to", "Reported", ""].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y">{(data || []).map((c) => (
              <tr key={c.id}><td className="td font-semibold">{c.id}</td><td className="td">{c.damage_type}</td><td className="td"><LevelBadge level={c.severity} /></td><td className="td"><LevelBadge level={c.priority} /></td>
                <td className="td"><StatusBadge status={c.status} /></td><td className="td">{c.ward_name}</td><td className="td">{c.assigned_to_name || <span className="text-stone-400">Unassigned</span>}</td>
                <td className="td text-stone-600">{fmtDate(c.created_at)}</td><td className="td"><Link className="btn btn-ghost !py-1" to={`/complaints/${c.id}`}>Manage</Link></td></tr>))}</tbody></table>
          {data?.length === 0 && <p className="p-4 text-center text-stone-500">No complaints match.</p>}
        </div>
      )}
    </>
  );
}
