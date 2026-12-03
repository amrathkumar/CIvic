import { api } from "../../lib/api";
import { ALL_STATUSES } from "../../lib/constants";
import { useAsync } from "../../lib/hooks";
import { ErrorNote, Loading, PageHeader } from "../../components/Layout";

function Bars({ title, data, order }) {
  const keys = order || Object.keys(data);
  const max = Math.max(1, ...keys.map((k) => data[k] || 0));
  return (
    <div className="card">
      <h2 className="mb-3 font-bold">{title}</h2>
      {keys.map((k) => (
        <div key={k} className="my-1.5 flex items-center gap-3 text-sm">
          <span className="w-36 shrink-0 truncate">{k}</span>
          <div className="h-3 flex-1 rounded bg-stone-100"><div className="h-3 rounded bg-asphalt" style={{ width: `${((data[k] || 0) / max) * 100}%` }} /></div>
          <b className="w-8 text-right">{data[k] || 0}</b>
        </div>
      ))}
    </div>
  );
}

export default function Overview() {
  const { data: s, error, loading } = useAsync(() => api.stats());
  if (loading) return <Loading />;
  if (error) return <ErrorNote error={error} />;
  const open = s.total - (s.by_status.Resolved || 0) - (s.by_status.Rejected || 0);
  return (
    <>
      <PageHeader title="Overview">Road-damage reports across all wards.</PageHeader>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Total reports", s.total], ["Open", open], ["High severity", s.by_severity.High || 0], ["Resolved", s.by_status.Resolved || 0]].map(([k, v]) => (
          <div key={k} className="card"><div className="text-3xl font-extrabold">{v}</div><div className="text-sm text-stone-600">{k}</div></div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="By status" data={s.by_status} order={ALL_STATUSES} />
        <Bars title="By ward" data={s.by_ward} />
        <Bars title="By severity" data={s.by_severity} order={["High", "Medium", "Low"]} />
        <Bars title="By damage type" data={s.by_type} />
      </div>
    </>
  );
}
