const STATUS = {
  Submitted: "bg-amber-100 text-amber-900", Verified: "bg-blue-100 text-blue-900",
  "In progress": "bg-orange-100 text-orange-900", Resolved: "bg-green-100 text-green-900",
  Rejected: "bg-stone-200 text-stone-700",
};
const LEVEL = { Low: "bg-green-100 text-green-900", Medium: "bg-yellow-100 text-yellow-900", High: "bg-red-100 text-red-900" };

export const StatusBadge = ({ status }) => <span className={`badge ${STATUS[status] || ""}`}>{status}</span>;
export const LevelBadge = ({ level, label }) => (
  <span className={`badge ${LEVEL[level] || "bg-stone-100"}`}>{label ? `${label}: ` : ""}{level}</span>
);
