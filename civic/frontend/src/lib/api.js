const API = import.meta.env?.VITE_API_URL || "http://localhost:8000";
const KEY = "civic_token";

export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = "GET", json, body } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload = body; // FormData / URLSearchParams set their own content type
  if (json) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(json);
  }
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Is the API running?");
  }
  if (res.status === 401 && token) {
    setToken(null);
    window.dispatchEvent(new Event("civic-logout"));
  }
  if (!res.ok) {
    let msg = res.statusText || "Request failed";
    try {
      const d = await res.json();
      msg = typeof d.detail === "string" ? d.detail : Array.isArray(d.detail) ? d.detail.map((x) => x.msg).join("; ") : msg;
    } catch { /* not JSON */ }
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return null;
  return (res.headers.get("content-type") || "").includes("json") ? res.json() : res.blob();
}

const qs = (o) => {
  const p = new URLSearchParams();
  Object.entries(o || {}).forEach(([k, v]) => v !== undefined && v !== null && v !== "" && p.set(k, v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const api = {
  login: (username, password) => request("/auth/login", { method: "POST", body: new URLSearchParams({ username, password }) }),
  register: (name, username, password) => request("/auth/register", { method: "POST", json: { name, username, password } }),
  me: () => request("/me"),
  wards: () => request("/wards"),
  analyse: (file) => { const f = new FormData(); f.append("image", file); return request("/ai/analyse", { method: "POST", body: f }); },
  createComplaint: (file, lat, lng, description) => {
    const f = new FormData();
    f.append("image", file); f.append("lat", lat); f.append("lng", lng); f.append("description", description);
    return request("/complaints", { method: "POST", body: f });
  },
  complaints: (params) => request(`/complaints${qs(params)}`),
  mapPins: () => request("/complaints/map"),
  nearby: (lat, lng, radius) => request(`/complaints/nearby${qs({ lat, lng, radius })}`),
  complaint: (id) => request(`/complaints/${id}`),
  updateComplaint: (id, body) => request(`/complaints/${id}`, { method: "PATCH", json: body }),
  imageBlob: async (id) => URL.createObjectURL(await request(`/complaints/${id}/image`)), // photos are private: fetch with the token
  notifications: (params) => request(`/notifications${qs(params)}`),
  unreadCount: () => request("/notifications/unread-count"),
  markRead: (id) => request(`/notifications/${id}/read`, { method: "POST" }),
  markAllRead: () => request("/notifications/read-all", { method: "POST" }),
  stats: () => request("/admin/stats"),
  officials: () => request("/admin/officials"),
  createOfficial: (b) => request("/admin/officials", { method: "POST", json: b }),
  setOfficialActive: (id, is_active) => request(`/admin/officials/${id}`, { method: "PATCH", json: { is_active } }),
  assign: (id, body) => request(`/admin/complaints/${id}/assign`, { method: "PATCH", json: body }),
};
