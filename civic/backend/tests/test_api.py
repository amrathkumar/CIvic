from io import BytesIO

from PIL import Image

from .conftest import WARD1, auth, jpeg


def report(client, headers, lat=WARD1[0], lng=WARD1[1], data=None, ctype="image/jpeg", desc="Deep pothole by the bus stop"):
    return client.post("/complaints", headers=headers, data={"lat": lat, "lng": lng, "description": desc},
                       files={"image": ("p.jpg", data if data is not None else jpeg(), ctype)})


def test_health(client):
    assert client.get("/health").json() == {"ok": True}


def test_registration_and_login_rules(client, people):
    dup = client.post("/auth/register", json={"name": "Asha", "username": "ASHA", "password": "citizen-pass-1"})
    assert dup.status_code == 409  # usernames are case-insensitive
    short = client.post("/auth/register", json={"name": "Kim", "username": "kim", "password": "short"})
    assert short.status_code == 422
    assert client.post("/auth/login", data={"username": "asha", "password": "wrong-pass"}).status_code == 401
    assert client.get("/me", headers=people["ward1"]).json()["role"] == "authority"


def test_role_gates(client, people):
    assert client.get("/complaints").status_code == 401
    assert client.get("/admin/stats", headers=people["asha"]).status_code == 403
    assert client.get("/admin/stats", headers=people["ward1"]).status_code == 403
    assert client.post("/ai/analyse", headers=people["ward1"], files={"image": ("a.jpg", jpeg(), "image/jpeg")}).status_code == 403
    assert report(client, people["admin"]).status_code == 403  # only citizens report


def test_wards_geojson(client, people):
    fc = client.get("/wards", headers=people["asha"]).json()
    assert len(fc["features"]) == 4
    assert fc["features"][0]["geometry"]["type"] == "MultiPolygon"


def test_report_validation(client, people):
    assert report(client, people["asha"], lat=20.0, lng=80.0).status_code == 422  # outside every ward
    assert report(client, people["asha"], data=b"not an image", ctype="image/jpeg").status_code == 400
    assert report(client, people["asha"], ctype="text/plain").status_code == 415
    assert report(client, people["asha"], desc="x").status_code == 422


def test_lifecycle(client, people):
    r = report(client, people["asha"])
    assert r.status_code == 201, r.text
    c = r.json()
    cid = c["id"]
    assert c["ward_name"] == "Ward 1 North-West" and c["status"] == "Submitted"
    assert c["ai_model"] == "stub" and c["ai_detections"] == []  # no weights installed in tests
    assert len(c["history"]) == 1

    # citizen + ward-1 officers are notified, ward-3 officers are not
    assert any(f"#{cid}" in n["message"] for n in client.get("/notifications", headers=people["asha"]).json())
    assert any(f"#{cid}" in n["message"] for n in client.get("/notifications", headers=people["ward1"]).json())
    assert not client.get("/notifications", headers=people["ward3"]).json()

    # segregation: other citizen and other-ward officer cannot see or touch it
    assert client.get(f"/complaints/{cid}", headers=people["ravi"]).status_code == 404
    assert client.get(f"/complaints/{cid}", headers=people["ward3"]).status_code == 404
    assert client.patch(f"/complaints/{cid}", headers=people["ward3"], json={"status": "Verified"}).status_code == 404
    assert client.get("/complaints", headers=people["ward3"]).json() == []
    assert client.get("/complaints", headers=people["ravi"]).json() == []
    assert [x["id"] for x in client.get("/complaints", headers=people["asha"]).json()] == [cid]

    # public map pins carry no personal data
    pin = next(p for p in client.get("/complaints/map", headers=people["ravi"]).json() if p["id"] == cid)
    assert "description" not in pin and "citizen_id" not in pin

    # citizen cannot update; officer verifies and prioritises
    assert client.patch(f"/complaints/{cid}", headers=people["asha"], json={"status": "Verified"}).status_code == 403
    assert client.patch(f"/complaints/{cid}", headers=people["ward1"], json={}).status_code == 422
    assert client.patch(f"/complaints/{cid}", headers=people["ward1"], json={"status": "Done"}).status_code == 422
    u = client.patch(f"/complaints/{cid}", headers=people["ward1"],
                     json={"status": "Verified", "priority": "High", "note": "Checked on site"}).json()
    assert u["status"] == "Verified" and u["priority"] == "High" and len(u["history"]) == 2
    assert "Checked on site" in u["history"][-1]["note"] and u["history"][-1]["by"] == "R. Kumar"
    assert any("Verified" in n["message"] for n in client.get("/notifications", headers=people["asha"]).json())

    # admin assigns: only an active official of the complaint's ward
    off = {o["username"]: o for o in client.get("/admin/officials", headers=people["admin"]).json()}
    bad = client.patch(f"/admin/complaints/{cid}/assign", headers=people["admin"], json={"assigned_to": off["ward3"]["id"]})
    assert bad.status_code == 422
    ok = client.patch(f"/admin/complaints/{cid}/assign", headers=people["admin"], json={"assigned_to": off["ward1"]["id"]})
    assert ok.status_code == 200 and ok.json()["assigned_to_name"] == "R. Kumar"
    mine = client.get("/complaints?assigned_to_me=true", headers=people["ward1"]).json()
    assert [x["id"] for x in mine] == [cid]
    assert client.get("/complaints?assigned_to_me=true", headers=people["ward2"]).json() == []
    # moving ward clears the assignment
    moved = client.patch(f"/admin/complaints/{cid}/assign", headers=people["admin"], json={"ward_id": off["ward2"]["ward_id"]})
    assert moved.json()["assigned_to"] is None and moved.json()["ward_id"] == off["ward2"]["ward_id"]
    client.patch(f"/admin/complaints/{cid}/assign", headers=people["admin"], json={"ward_id": off["ward1"]["ward_id"]})

    # resolve
    done = client.patch(f"/complaints/{cid}", headers=people["ward1"], json={"status": "Resolved", "note": "Patched"})
    assert done.json()["status"] == "Resolved"
    assert client.get("/complaints?status=Resolved", headers=people["asha"]).json()[0]["id"] == cid


def test_photo_privacy_and_exif(client, people):
    original = jpeg()
    assert Image.open(BytesIO(original)).getexif().get(0x010F) == "TestCam"  # the upload had metadata
    cid = report(client, people["asha"], data=original).json()["id"]
    r = client.get(f"/complaints/{cid}/image", headers=people["asha"])
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert len(Image.open(BytesIO(r.content)).getexif()) == 0  # stripped
    assert client.get(f"/complaints/{cid}/image", headers=people["ward1"]).status_code == 200
    assert client.get(f"/complaints/{cid}/image", headers=people["ravi"]).status_code == 404
    assert client.get(f"/complaints/{cid}/image").status_code == 401


def test_nearby_history(client, people):
    near = client.get("/complaints/nearby", params={"lat": WARD1[0], "lng": WARD1[1]}, headers=people["ravi"]).json()
    assert near and near[0]["distance_m"] < 1
    far = client.get("/complaints/nearby", params={"lat": 12.28, "lng": 76.66}, headers=people["ravi"]).json()
    assert far == []
    wide = client.get("/complaints/nearby", params={"lat": WARD1[0] + 0.0005, "lng": WARD1[1], "radius": 100},
                      headers=people["ravi"]).json()
    assert wide and 40 < wide[0]["distance_m"] < 70  # ~55 m north


def test_notifications_read(client, people):
    h = people["asha"]
    assert client.get("/notifications/unread-count", headers=h).json()["count"] > 0
    first = client.get("/notifications", headers=h).json()[0]
    assert client.post(f"/notifications/{first['id']}/read", headers=h).status_code == 204
    assert client.post(f"/notifications/{first['id']}/read", headers=people["ravi"]).status_code == 404
    client.post("/notifications/read-all", headers=h)
    assert client.get("/notifications/unread-count", headers=h).json()["count"] == 0


def test_admin_officials_and_stats(client, people):
    s = client.get("/admin/stats", headers=people["admin"]).json()
    assert s["total"] >= 2 and len(s["by_ward"]) == 4 and "Resolved" in s["by_status"]
    wid = client.get("/wards", headers=people["admin"]).json()["features"][3]["id"]
    new = {"name": "T. Rao", "username": "trao", "password": "official-pass-1", "ward_id": wid}
    created = client.post("/admin/officials", headers=people["admin"], json=new)
    assert created.status_code == 201 and created.json()["role"] == "authority"
    assert client.post("/admin/officials", headers=people["admin"], json=new).status_code == 409
    assert client.post("/admin/officials", headers=people["admin"], json={**new, "username": "x1", "ward_id": 999}).status_code == 422
    assert client.post("/admin/officials", headers=people["asha"], json=new).status_code == 403
    auth(client, "trao", "official-pass-1")
    off = created.json()
    assert client.patch(f"/admin/officials/{off['id']}", headers=people["admin"], json={"is_active": False}).json()["is_active"] is False
    assert client.post("/auth/login", data={"username": "trao", "password": "official-pass-1"}).status_code == 401
