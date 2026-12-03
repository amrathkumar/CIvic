import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { ALL_STATUSES } from "../lib/constants";
import { useAsync, useWards } from "../lib/hooks";
import { ErrorNote, Loading, PageHeader } from "../components/Layout";
import MapView, { MapLegend } from "../components/MapView";

/** One map page for every portal: citizens see anonymous city-wide pins, officials see their ward, admins see all. */
export default function MapPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { geojson } = useWards();
  const [status, setStatus] = useState("");
  const { data, error, loading } = useAsync(() => (user.role === "authority" ? api.complaints({ limit: 200 }) : user.role === "admin" ? api.mapPins() : api.mapPins()));
  const pins = (data || []).filter((p) => !status || p.status === status);
  const staff = user.role !== "citizen";
  return (
    <>
      <PageHeader title={user.role === "authority" ? "Ward map" : user.role === "admin" ? "City map" : "Public map"}>
        {staff ? "Click a pin to open the complaint." : "Every reported road defect in the city. Details of other people's reports stay private."}
      </PageHeader>
      <div className="mb-3 flex items-center gap-3">
        <label className="text-sm font-semibold" htmlFor="st">Status</label>
        <select id="st" className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>{ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <span className="text-sm text-stone-500">{pins.length} shown</span>
      </div>
      <ErrorNote error={error} />
      {loading ? <Loading /> : <MapView height="560px" wards={geojson} pins={pins} onPinClick={staff ? (p) => nav(`/complaints/${p.id}`) : undefined} />}
      <MapLegend />
    </>
  );
}
