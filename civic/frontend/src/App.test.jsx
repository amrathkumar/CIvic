import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./lib/auth";

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const WARDS = { type: "FeatureCollection", features: [{ type: "Feature", id: 1, properties: { id: 1, name: "Ward 1" }, geometry: { type: "MultiPolygon", coordinates: [[[[76.6, 12.29], [76.64, 12.29], [76.64, 12.33], [76.6, 12.33], [76.6, 12.29]]]] } }] };
const COMPLAINT = { id: 7, damage_type: "Pothole", severity: "High", priority: "High", status: "Submitted", description: "Big hole near the bus stop", lat: 12.31, lng: 76.62, ward_id: 1, ward_name: "Ward 1", assigned_to: null, assigned_to_name: null, ai_detections: [], ai_model: "stub", ai_confidence: 0, created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z", history: [{ status: "Submitted", note: "Complaint submitted", by: "Asha", changed_at: "2026-12-01T10:00:00Z" }] };

function mockApi(user) {
  vi.stubGlobal("fetch", vi.fn(async (url) => {
    const path = String(url).replace("http://localhost:8000", "");
    if (path === "/me") return user ? json(user) : json({ detail: "no" }, 401);
    if (path === "/wards") return json(WARDS);
    if (path === "/notifications/unread-count") return json({ count: 2 });
    if (path.startsWith("/complaints/map")) return json([]);
    if (path.startsWith("/complaints/7")) return json(COMPLAINT);
    if (path.startsWith("/complaints")) return json([COMPLAINT]);
    if (path === "/admin/stats") return json({ total: 3, by_status: { Submitted: 2, Resolved: 1 }, by_ward: { "Ward 1": 3 }, by_severity: { High: 1 }, by_type: { Pothole: 3 } });
    return json({ detail: "not mocked" }, 404);
  }));
}

const go = (path) => render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>);

describe("portals", () => {
  beforeEach(() => { localStorage.clear(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("sends signed-out visitors to the login page", async () => {
    mockApi(null);
    go("/citizen");
    expect(await screen.findByText("Sign in", { selector: "h1" })).toBeTruthy();
  });

  it("opens the citizen dashboard for a citizen", async () => {
    localStorage.setItem("civic_token", "t");
    mockApi({ id: 1, name: "Asha", username: "asha", role: "citizen", ward_id: null });
    go("/citizen");
    expect(await screen.findByText("My reports", { selector: "h1" })).toBeTruthy();
    expect(await screen.findByText(/#7 Pothole/)).toBeTruthy();
  });

  it("keeps a citizen out of the admin portal", async () => {
    localStorage.setItem("civic_token", "t");
    mockApi({ id: 1, name: "Asha", username: "asha", role: "citizen", ward_id: null });
    go("/admin");
    expect(await screen.findByText("My reports", { selector: "h1" })).toBeTruthy();
  });

  it("opens the ward queue for an authority", async () => {
    localStorage.setItem("civic_token", "t");
    mockApi({ id: 2, name: "R. Kumar", username: "ward1", role: "authority", ward_id: 1 });
    go("/");
    expect(await screen.findByText("Ward queue", { selector: "h1" })).toBeTruthy();
    expect(await screen.findByText("Verify")).toBeTruthy();
  });

  it("shows the admin overview with stats", async () => {
    localStorage.setItem("civic_token", "t");
    mockApi({ id: 3, name: "Administrator", username: "admin", role: "admin", ward_id: null });
    go("/admin");
    expect(await screen.findByText("Total reports")).toBeTruthy();
  });

  it("shows the update form to officials but not to citizens", async () => {
    localStorage.setItem("civic_token", "t");
    mockApi({ id: 2, name: "R. Kumar", username: "ward1", role: "authority", ward_id: 1 });
    go("/complaints/7");
    expect(await screen.findByText("Verify, prioritise and update repair")).toBeTruthy();
    cleanup();
    mockApi({ id: 1, name: "Asha", username: "asha", role: "citizen", ward_id: null });
    go("/complaints/7");
    await screen.findByText(/#7 Pothole/);
    await waitFor(() => expect(screen.queryByText("Verify, prioritise and update repair")).toBeNull());
  });

  it("renders the report form with the Leaflet map", async () => {
    localStorage.setItem("civic_token", "t");
    mockApi({ id: 1, name: "Asha", username: "asha", role: "citizen", ward_id: null });
    const { container } = go("/citizen/report");
    expect(await screen.findByText("Report road damage", { selector: "h1" })).toBeTruthy();
    await waitFor(() => expect(container.querySelector(".leaflet-container")).toBeTruthy());
  });
});
