import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { useAsync, useWards } from "../../lib/hooks";
import { ErrorNote, PageHeader } from "../../components/Layout";
import { ImageWithBoxes } from "../../components/ImageWithBoxes";
import { LevelBadge, StatusBadge } from "../../components/Badges";
import MapView, { MapLegend } from "../../components/MapView";

export default function Report() {
  const nav = useNavigate();
  const { geojson } = useWards();
  const pins = useAsync(() => api.mapPins());
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [ai, setAi] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [pos, setPos] = useState(null);
  const [gpsMsg, setGpsMsg] = useState("");
  const [near, setNear] = useState([]);
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);
  useEffect(() => {
    if (!pos) return;
    api.nearby(pos.lat, pos.lng).then(setNear).catch(() => setNear([]));
  }, [pos?.lat, pos?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const onFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFile(f); setPreview(URL.createObjectURL(f)); setAi(null); setErr(null); setAiBusy(true);
    try { setAi(await api.analyse(f)); } catch (x) { setErr(x); } finally { setAiBusy(false); }
  };

  const useMyLocation = () => {
    setGpsMsg("");
    if (!navigator.geolocation) return setGpsMsg("This browser has no location support. Tap the map to place the pin.");
    if (!window.isSecureContext) return setGpsMsg("Location needs HTTPS (or localhost). Tap the map to place the pin instead.");
    setGpsMsg("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }); setGpsMsg(""); },
      (e) => setGpsMsg(e.code === 1 ? "Location permission was denied. Allow it in your browser, or tap the map." : "Could not get your location. Tap the map to place the pin."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return setErr(new Error("Add a photo of the damage."));
    if (!pos) return setErr(new Error("Choose the location: use your location or tap the map."));
    setBusy(true); setErr(null);
    try { nav(`/complaints/${(await api.createComplaint(file, pos.lat, pos.lng, desc.trim())).id}`); }
    catch (x) { setErr(x); setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Report road damage">Add a photo, mark the spot and describe the problem. The AI checks the photo and the right ward office is notified.</PageHeader>
      <form onSubmit={submit} className="grid gap-5 lg:grid-cols-2">
        <div className="card">
          <h2 className="font-bold">1. Photo</h2>
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={onFile} className="input mt-2" aria-label="Photo of the damage" />
          {preview && <div className="mt-3"><ImageWithBoxes src={preview} detections={ai?.detections || []} alt="Your photo" /></div>}
          {aiBusy && <p className="mt-2 text-sm text-stone-500">Analysing photo…</p>}
          {ai && (
            <div className="mt-3 rounded border-l-4 border-marking bg-stone-50 p-3 text-sm">
              <b>AI result:</b> {ai.damage_type} <LevelBadge level={ai.severity} label="Severity" />
              {ai.confidence > 0 && <span className="text-stone-500"> · {Math.round(ai.confidence * 100)}% confidence</span>}
              {ai.model === "stub" && <div className="text-xs text-stone-500">AI models are not installed yet, so this is a placeholder. Officials will verify your report.</div>}
            </div>
          )}
          <h2 className="mt-5 font-bold">2. Describe the problem</h2>
          <textarea className="input mt-2" rows={3} minLength={3} maxLength={1000} required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Where exactly is it, and what is the risk to traffic?" aria-label="Description" />
          <ErrorNote error={err} />
          <button className="btn btn-accent mt-4 w-full" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</button>
        </div>
        <div className="card">
          <h2 className="font-bold">3. Location</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-ghost" onClick={useMyLocation}>📍 Use my location</button>
            <span className="text-sm text-stone-500">or tap the map</span>
          </div>
          {gpsMsg && <p role="status" className="mt-2 text-sm text-stone-600">{gpsMsg}</p>}
          <div className="mt-3"><MapView height="340px" wards={geojson} pins={pins.data || []} picked={pos} onPick={(lat, lng) => setPos({ lat, lng })} /></div>
          <MapLegend />
          <p className="mt-2 text-sm text-stone-600">{pos ? `Pin at ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}${pos.accuracy ? ` (±${Math.round(pos.accuracy)} m)` : ""}` : "No location chosen yet."}</p>
          {near.length > 0 && (
            <div className="mt-3 rounded bg-amber-50 p-3 text-sm">
              <b>{near.length} report{near.length > 1 ? "s" : ""} already within {Math.round(Math.max(...near.map((n) => n.distance_m)))} m</b> — you can still submit if this is a different spot.
              <ul className="mt-1 space-y-1">{near.slice(0, 4).map((n) => <li key={n.id}>{n.damage_type} · {Math.round(n.distance_m)} m away · <StatusBadge status={n.status} /></li>)}</ul>
            </div>
          )}
        </div>
      </form>
    </>
  );
}
