import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ALL_STATUSES, PRIORITIES, ROLE_HOME } from "../lib/constants";
import { fmtDate, useAsync, useWards } from "../lib/hooks";
import { ErrorNote, Loading, PageHeader } from "../components/Layout";
import { LevelBadge, StatusBadge } from "../components/Badges";
import { SecureImage } from "../components/ImageWithBoxes";
import MapView from "../components/MapView";
import StatusTracker from "../components/StatusTracker";

function UpdatePanel({ c, onDone }) {
  const [f, setF] = useState({ status: c.status, priority: c.priority, note: "" });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const changed = f.status !== c.status || f.priority !== c.priority || f.note.trim();
  const save = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    const body = {};
    if (f.status !== c.status) body.status = f.status;
    if (f.priority !== c.priority) body.priority = f.priority;
    if (f.note.trim()) body.note = f.note.trim();
    try { await api.updateComplaint(c.id, body); setF({ ...f, note: "" }); onDone(); } catch (x) { setErr(x); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="card">
      <h2 className="font-bold">Verify, prioritise and update repair</h2>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="s">Status</label><select id="s" className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label className="label" htmlFor="p">Priority</label><select id="p" className="input" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      <label className="label" htmlFor="n">Note for the history (the citizen can read it)</label>
      <textarea id="n" className="input" rows={2} maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Crew scheduled for Friday" />
      <ErrorNote error={err} />
      <button className="btn btn-primary mt-3" disabled={!changed || busy}>{busy ? "Saving…" : "Save update"}</button>
    </form>
  );
}

function AssignPanel({ c, onDone }) {
  const { list: wards } = useWards();
  const officials = useAsync(() => api.officials());
  const [ward, setWard] = useState(String(c.ward_id));
  const [official, setOfficial] = useState(c.assigned_to ? String(c.assigned_to) : "");
  const [err, setErr] = useState(null);
  const inWard = (officials.data || []).filter((o) => o.ward_id === Number(ward) && o.is_active);
  const save = async (e) => {
    e.preventDefault(); setErr(null);
    const body = {};
    if (Number(ward) !== c.ward_id) body.ward_id = Number(ward);
    if (official && Number(official) !== c.assigned_to && Number(ward) === c.ward_id) body.assigned_to = Number(official);
    try { await api.assign(c.id, body); onDone(); } catch (x) { setErr(x); }
  };
  return (
    <form onSubmit={save} className="card">
      <h2 className="font-bold">Administrator: ward and assignment</h2>
      <label className="label" htmlFor="w">Ward</label>
      <select id="w" className="input" value={ward} onChange={(e) => { setWard(e.target.value); setOfficial(""); }}>{wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
      <label className="label" htmlFor="o">Assigned official</label>
      <select id="o" className="input" value={official} onChange={(e) => setOfficial(e.target.value)} disabled={Number(ward) !== c.ward_id}>
        <option value="">{Number(ward) !== c.ward_id ? "Save the ward change first" : "Unassigned"}</option>{inWard.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      <ErrorNote error={err} />
      <button className="btn btn-primary mt-3">Save assignment</button>
    </form>
  );
}

export default function ComplaintDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: c, error, loading, reload } = useAsync(() => api.complaint(id), [id]);
  if (loading) return <Loading />;
  if (error) return <><ErrorNote error={error} /><Link className="underline" to={ROLE_HOME[user.role]}>Back</Link></>;
  const closed = c.status === "Resolved" || c.status === "Rejected";
  return (
    <>
      <Link to={ROLE_HOME[user.role]} className="text-sm underline">← Back</Link>
      <div className="mt-2"><PageHeader title={`#${c.id} ${c.damage_type}`}>{c.ward_name} · reported {fmtDate(c.created_at)}</PageHeader></div>
      <div className="mb-4 flex flex-wrap items-center gap-2"><StatusBadge status={c.status} /><LevelBadge level={c.severity} label="Severity (AI)" /><LevelBadge level={c.priority} label="Priority" />{c.assigned_to_name && <span className="badge bg-stone-100">Assigned: {c.assigned_to_name}</span>}</div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <div className="card"><SecureImage complaintId={c.id} detections={c.ai_detections} />
            <p className="mt-3 text-sm">{c.description}</p>
            <p className="mt-2 text-xs text-stone-500">AI: {c.damage_type}{c.ai_confidence ? ` · ${Math.round(c.ai_confidence * 100)}% confidence` : ""} · model: {c.ai_model || "—"}</p></div>
          <div className="card"><h2 className="mb-2 font-bold">Progress</h2><StatusTracker status={c.status} />
            <ol className="mt-4 space-y-3 border-l-2 border-stone-200 pl-4">
              {c.history.map((h, i) => (
                <li key={i} className="relative text-sm"><span className="absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full bg-asphalt" />
                  <b>{h.status}</b> <span className="text-stone-500">· {fmtDate(h.changed_at)} · {h.by}</span>{h.note && <div className="text-stone-700">{h.note}</div>}</li>))}
            </ol></div>
        </div>
        <div className="space-y-5">
          <MapView height="280px" pins={[c]} />
          {user.role !== "citizen" && <UpdatePanel key={c.updated_at} c={c} onDone={reload} />}
          {user.role === "admin" && !closed && <AssignPanel key={`${c.ward_id}-${c.assigned_to}`} c={c} onDone={reload} />}
        </div>
      </div>
    </>
  );
}
