// End-to-end check of the frontend's API layer against a running backend:
//   (backend) python -m app.seed && uvicorn app.main:app      then      npm run e2e
// Uses the real src/lib/api.js, so it exercises exactly what the browser calls.
const PASSWORD = process.env.SEED_PASSWORD || "change-me-123";
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.window = { dispatchEvent() {} };
const { api, setToken, ApiError } = await import("../src/lib/api.js");

const JPEG = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAwAEADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDFooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD/9k=", "base64");
let passed = 0;
const ok = (cond, label) => { if (!cond) { console.error("FAIL:", label); process.exit(1); } console.log("ok  ", label); passed++; };
const signIn = async (u, p = PASSWORD) => { const r = await api.login(u, p); setToken(r.access_token); return r.user; };
const rejects = async (fn, status) => { try { await fn(); return false; } catch (e) { return e instanceof ApiError && e.status === status; } };
const photo = () => new File([JPEG], "damage.jpg", { type: "image/jpeg" });

const name = "e2e" + Date.now().toString(36);
await api.register("E2E Citizen", name, "citizen-pass-1");
ok((await signIn(name, "citizen-pass-1")).role === "citizen", "citizen registers and signs in");

const wards = await api.wards();
ok(wards.features.length >= 1, "wards load as GeoJSON for the map");
const ai = await api.analyse(photo());
ok(ai.damage_type && ai.severity && Array.isArray(ai.detections), "AI preview returns type, severity and boxes");

const c = await api.createComplaint(photo(), 12.31, 76.62, "E2E pothole near the bus stop");
ok(c.id && c.status === "Submitted" && c.ward_name, "citizen submits a report with photo + GPS point");
ok((await api.complaints()).some((x) => x.id === c.id), "report appears in the citizen's list");
ok((await api.nearby(12.31, 76.62)).some((x) => x.id === c.id), "PostGIS nearby search finds the report");
ok((await api.mapPins()).some((p) => p.id === c.id), "report appears on the public map");
const blobUrl = await api.imageBlob(c.id);
ok(blobUrl.startsWith("blob:"), "private photo loads with the token");
ok(await rejects(() => api.stats(), 403), "citizen is blocked from the admin API");
ok((await api.unreadCount()).count >= 1, "citizen has a notification for the new report");

const officer = await signIn("ward1");
ok(officer.role === "authority", "ward official signs in");
ok((await api.complaints()).some((x) => x.id === c.id), "official sees the report in the ward queue");
const verified = await api.updateComplaint(c.id, { status: "Verified", priority: "High", note: "Checked on site" });
ok(verified.status === "Verified" && verified.history.length === 2, "official verifies and prioritises");
ok(await rejects(() => api.officials(), 403), "official is blocked from admin endpoints");
await signIn("ward3");
ok(await rejects(() => api.complaint(c.id), 404), "an official from another ward cannot open it");

await signIn("admin");
const stats = await api.stats();
ok(stats.total >= 1 && Object.keys(stats.by_ward).length >= 1, "admin sees statistics");
const off = (await api.officials()).find((o) => o.username === "ward1");
const assigned = await api.assign(c.id, { assigned_to: off.id });
ok(assigned.assigned_to_name === off.name, "admin assigns the report to an official");

await signIn(name, "citizen-pass-1");
const notes = await api.notifications();
ok(notes.some((n) => n.message.includes("Verified")), "citizen is notified that the report was verified");
await api.markAllRead();
ok((await api.unreadCount()).count === 0, "notifications can be marked as read");
const mine = await api.complaint(c.id);
ok(mine.history.length >= 3, "citizen sees the full progress history");
console.log(`\n${passed} checks passed`);
