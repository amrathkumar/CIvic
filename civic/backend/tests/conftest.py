import os
import tempfile
from io import BytesIO

os.environ.setdefault("DATABASE_URL", "postgresql://civic:civic@localhost:5432/civic")
os.environ["UPLOAD_DIR"] = tempfile.mkdtemp()
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-0123456789"
os.environ["SEED_PASSWORD"] = "seed-pass-123"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

PASSWORD = "seed-pass-123"
WARD1 = (12.31, 76.62)  # inside "Ward 1 North-West"


def jpeg(exif: bool = True) -> bytes:
    img = Image.new("RGB", (120, 80), (90, 90, 90))
    ex = Image.Exif()
    ex[0x010F], ex[0x0110] = "TestCam", "Model X"
    buf = BytesIO()
    img.save(buf, "JPEG", exif=ex if exif else None)
    return buf.getvalue()


def auth(client, username, password=PASSWORD):
    r = client.post("/auth/login", data={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="session")
def client():
    from app import seed
    from app.db import engine
    from app.main import app
    from app.models import Base

    Base.metadata.drop_all(engine)
    seed.main()
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def people(client):
    """Two citizens plus the seeded admin and ward officers, each with auth headers."""
    out = {}
    for u in ("asha", "ravi"):
        r = client.post("/auth/register", json={"name": u.title(), "username": u, "password": "citizen-pass-1"})
        assert r.status_code == 201, r.text
        out[u] = auth(client, u, "citizen-pass-1")
    for u in ("admin", "ward1", "ward2", "ward3", "ward4"):
        out[u] = auth(client, u)
    return out
