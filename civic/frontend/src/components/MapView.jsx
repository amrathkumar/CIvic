import { useEffect } from "react";
import L from "leaflet";
import { CircleMarker, GeoJSON, MapContainer, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { MYSURU, SEVERITY_COLOR } from "../lib/constants";

function Fit({ pins, wards, focus }) {
  const map = useMap();
  useEffect(() => {
    // no `return map.xxx()` here: React would treat the returned map as a cleanup function
    if (focus) {
      map.flyTo(focus, 17);
    } else if (pins?.length) {
      map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])).pad(0.3), { maxZoom: 16 });
    } else if (wards?.features?.length) {
      map.fitBounds(L.geoJSON(wards).getBounds());
    }
  }, [focus?.[0], focus?.[1], pins?.length, wards?.features?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function Picker({ onPick }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

/**
 * Leaflet map on OpenStreetMap tiles.
 * pins: [{id, lat, lng, damage_type, severity, status}]  wards: GeoJSON  picked: {lat, lng}  onPick(lat, lng)
 */
export default function MapView({ pins = [], wards = null, picked = null, onPick, onPinClick, height = "420px" }) {
  return (
    <MapContainer center={MYSURU} zoom={13} style={{ height, width: "100%" }} className="rounded-lg border border-stone-300">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                 url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
      {wards && <GeoJSON key={wards.features.length} data={wards}
        style={{ color: "#57534e", weight: 2, fillOpacity: 0.04, dashArray: "6 6" }}
        onEachFeature={(f, layer) => layer.bindTooltip(f.properties.name, { sticky: true })} />}
      {pins.map((p) => (
        <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={9} pathOptions={{ color: "#1d2125", weight: 2, fillColor: SEVERITY_COLOR[p.severity], fillOpacity: 0.9 }}
                      eventHandlers={onPinClick ? { click: () => onPinClick(p) } : undefined}>
          <Popup>
            <b>{p.damage_type}</b><br />Severity: {p.severity}<br />Status: {p.status}
          </Popup>
        </CircleMarker>
      ))}
      {picked && <CircleMarker center={[picked.lat, picked.lng]} radius={11} pathOptions={{ color: "#fff", weight: 3, fillColor: "#2b6cb0", fillOpacity: 1 }} />}
      {onPick && <Picker onPick={onPick} />}
      <Fit pins={picked ? [] : pins} wards={wards} focus={picked ? [picked.lat, picked.lng] : null} />
    </MapContainer>
  );
}

export function MapLegend() {
  return (
    <div className="mt-2 flex flex-wrap gap-4 text-xs text-stone-600">
      {Object.entries(SEVERITY_COLOR).map(([k, c]) => (
        <span key={k} className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-full border border-asphalt" style={{ background: c }} />{k} severity</span>
      ))}
    </div>
  );
}
