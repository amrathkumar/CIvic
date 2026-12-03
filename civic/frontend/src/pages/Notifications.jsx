import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { fmtDate, useAsync } from "../lib/hooks";
import { ErrorNote, Loading, PageHeader } from "../components/Layout";

export default function Notifications() {
  const nav = useNavigate();
  const { data, error, loading, reload } = useAsync(() => api.notifications());
  const open = async (n) => {
    if (!n.is_read) await api.markRead(n.id).catch(() => {});
    n.complaint_id ? nav(`/complaints/${n.complaint_id}`) : reload();
  };
  return (
    <>
      <PageHeader title="Notifications" />
      <div className="mb-3"><button className="btn btn-ghost" onClick={async () => { await api.markAllRead(); reload(); }}>Mark all as read</button></div>
      <ErrorNote error={error} />
      {loading ? <Loading /> : (data || []).length === 0 ? <div className="card text-center text-stone-600">You are all caught up.</div> : (
        <ul className="space-y-2">{data.map((n) => (
          <li key={n.id}><button onClick={() => open(n)} className={`card block w-full text-left hover:border-asphalt ${n.is_read ? "" : "border-l-4 !border-l-marking"}`}>
            <span className={n.is_read ? "" : "font-semibold"}>{n.message}</span><span className="block text-xs text-stone-500">{fmtDate(n.created_at)}</span></button></li>))}</ul>
      )}
    </>
  );
}
