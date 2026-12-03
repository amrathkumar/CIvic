import { useEffect, useState } from "react";
import { api } from "../lib/api";

/** A photo with the AI's detection boxes (normalised 0-1 coordinates) drawn on top. */
export function ImageWithBoxes({ src, detections = [], alt = "Road damage" }) {
  return (
    <div className="relative inline-block max-w-full">
      <img src={src} alt={alt} className="max-h-96 max-w-full rounded" />
      {detections.map((d, i) => (
        <div key={i} className="absolute border-2 border-marking" style={{
          left: `${d.box[0] * 100}%`, top: `${d.box[1] * 100}%`,
          width: `${(d.box[2] - d.box[0]) * 100}%`, height: `${(d.box[3] - d.box[1]) * 100}%`,
        }}>
          <span className="absolute -top-5 left-0 whitespace-nowrap bg-marking px-1 text-[11px] font-bold">
            {d.label} {Math.round(d.conf * 100)}%
          </span>
        </div>
      ))}
    </div>
  );
}

/** Photos are private, so they are fetched with the login token and shown from a blob URL. */
export function SecureImage({ complaintId, detections }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url;
    api.imageBlob(complaintId).then((u) => { url = u; setSrc(u); }).catch(() => setFailed(true));
    return () => url && URL.revokeObjectURL(url);
  }, [complaintId]);
  if (failed) return <p className="text-sm text-stone-500">Photo unavailable.</p>;
  if (!src) return <div className="h-48 w-full animate-pulse rounded bg-stone-200" />;
  return <ImageWithBoxes src={src} detections={detections || []} />;
}
