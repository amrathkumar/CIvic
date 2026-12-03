import { STATUSES } from "../lib/constants";

export default function StatusTracker({ status }) {
  if (status === "Rejected") return <p className="text-sm font-semibold text-stone-600">This report was rejected by the authority.</p>;
  const at = STATUSES.indexOf(status);
  return (
    <ol className="flex items-center gap-1" aria-label={`Progress: ${status}`}>
      {STATUSES.map((s, i) => (
        <li key={s} className="flex flex-1 flex-col items-center text-center">
          <div className={`h-1.5 w-full rounded ${i <= at ? "bg-green-600" : "bg-stone-200"}`} />
          <span className={`mt-1 text-[11px] ${i === at ? "font-bold" : "text-stone-500"}`}>{s}</span>
        </li>
      ))}
    </ol>
  );
}
