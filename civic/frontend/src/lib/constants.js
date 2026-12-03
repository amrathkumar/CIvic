export const STATUSES = ["Submitted", "Verified", "In progress", "Resolved"];
export const ALL_STATUSES = [...STATUSES, "Rejected"];
export const PRIORITIES = ["Low", "Medium", "High"];
export const PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 };
export const SEVERITY_COLOR = { Low: "#2f8f5b", Medium: "#f2b705", High: "#d9480f" };
export const ROLE_HOME = { citizen: "/citizen", authority: "/authority", admin: "/admin" };
export const ROLE_LABEL = { citizen: "Citizen", authority: "Authority", admin: "Administrator" };
export const MYSURU = [12.2958, 76.6394]; // map centre until ward boundaries load
