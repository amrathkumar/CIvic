import { useEffect, useState } from "react";
import { api } from "./api";

/** Run an async loader; returns { data, error, loading, reload }. */
export function useAsync(fn, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    set((s) => ({ ...s, loading: true, error: null }));
    fn().then((data) => live && set({ data, error: null, loading: false }))
        .catch((error) => live && set({ data: null, error, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** Ward boundaries (GeoJSON for Leaflet) plus id -> name lookups. */
export function useWards() {
  const { data } = useAsync(() => api.wards());
  const list = (data?.features || []).map((f) => f.properties);
  return { geojson: data, list, names: Object.fromEntries(list.map((w) => [w.id, w.name])) };
}

export const fmtDate = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
