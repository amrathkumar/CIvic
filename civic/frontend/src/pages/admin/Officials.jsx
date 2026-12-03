import { useState } from "react";
import { api } from "../../lib/api";
import { useAsync, useWards } from "../../lib/hooks";
import { ErrorNote, Loading, PageHeader } from "../../components/Layout";

export default function Officials() {
  const { list: wards, names } = useWards();
  const { data, error, loading, reload } = useAsync(() => api.officials());
  const [f, setF] = useState({ name: "", username: "", password: "", ward_id: "" });
  const [err, setErr] = useState(null);
  const [ok, setOk] = useState("");
  const create = async (e) => {
    e.preventDefault(); setErr(null); setOk("");
    try {
      await api.createOfficial({ ...f, username: f.username.trim().toLowerCase(), ward_id: Number(f.ward_id) });
      setOk(`Account "${f.username}" created. Share the password with the official privately.`);
      setF({ name: "", username: "", password: "", ward_id: "" }); reload();
    } catch (x) { setErr(x); }
  };
  const toggle = async (o) => { setErr(null); try { await api.setOfficialActive(o.id, !o.is_active); reload(); } catch (x) { setErr(x); } };
  return (
    <>
      <PageHeader title="Officials">Ward officials can only see and update complaints in their own ward.</PageHeader>
      <div className="grid gap-5 lg:grid-cols-3">
        <form onSubmit={create} className="card h-fit">
          <h2 className="font-bold">Add an official</h2>
          <label className="label" htmlFor="on">Full name</label><input id="on" className="input" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <label className="label" htmlFor="ou">Username</label><input id="ou" className="input" required pattern="[A-Za-z0-9_.\-]{3,32}" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
          <label className="label" htmlFor="op">Temporary password (8+)</label><input id="op" type="password" className="input" required minLength={8} maxLength={72} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <label className="label" htmlFor="ow">Ward</label>
          <select id="ow" className="input" required value={f.ward_id} onChange={(e) => setF({ ...f, ward_id: e.target.value })}><option value="">Choose…</option>{wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          <ErrorNote error={err} />{ok && <p className="mt-2 rounded bg-green-50 p-2 text-sm text-green-800">{ok}</p>}
          <button className="btn btn-primary mt-4 w-full">Create account</button>
        </form>
        <div className="card overflow-x-auto !p-0 lg:col-span-2">
          {loading ? <Loading /> : (
            <table className="w-full"><thead className="border-b"><tr>{["Name", "Username", "Ward", "Status", ""].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody className="divide-y">{(data || []).map((o) => (
                <tr key={o.id}><td className="td font-semibold">{o.name}</td><td className="td">{o.username}</td><td className="td">{names[o.ward_id]}</td>
                  <td className="td">{o.is_active ? <span className="badge bg-green-100 text-green-900">Active</span> : <span className="badge bg-stone-200 text-stone-700">Disabled</span>}</td>
                  <td className="td"><button className="btn btn-ghost !py-1" onClick={() => toggle(o)}>{o.is_active ? "Disable" : "Enable"}</button></td></tr>))}</tbody></table>
          )}
          <ErrorNote error={error} />
        </div>
      </div>
    </>
  );
}
