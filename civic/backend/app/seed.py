"""Create tables, the four demo wards and starter accounts.  Run: python -m app.seed"""
from geoalchemy2 import WKTElement
from sqlalchemy import select, text

from .config import settings
from .db import SessionLocal, engine
from .models import Base, User, Ward
from .security import hash_password

# (min lng, min lat, max lng, max lat): four quadrants over Mysuru, matching the prototype.
# Replace these with the real ward boundaries (import a GeoJSON/shapefile) for production.
WARDS = {
    "Ward 1 North-West": (76.60, 12.295, 76.64, 12.33),
    "Ward 2 North-East": (76.64, 12.295, 76.68, 12.33),
    "Ward 3 South-West": (76.60, 12.26, 76.64, 12.295),
    "Ward 4 South-East": (76.64, 12.26, 76.68, 12.295),
}
OFFICIALS = [("R. Kumar", "ward1"), ("S. Naik", "ward2"), ("A. Fernandes", "ward3"), ("M. Hegde", "ward4")]


def box(x1, y1, x2, y2):
    return WKTElement(f"MULTIPOLYGON((({x1} {y1},{x2} {y1},{x2} {y2},{x1} {y2},{x1} {y1})))", srid=4326)


def main():
    with engine.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        ward_ids = []
        for name, b in WARDS.items():
            ward = db.scalar(select(Ward).where(Ward.name == name)) or Ward(name=name, boundary=box(*b))
            db.add(ward)
            db.flush()
            ward_ids.append(ward.id)
        accounts = [("Administrator", "admin", "admin", None)] + [
            (n, u, "authority", ward_ids[i]) for i, (n, u) in enumerate(OFFICIALS)
        ]
        for name, username, role, ward_id in accounts:
            if not db.scalar(select(User.id).where(User.username == username)):
                db.add(User(name=name, username=username, role=role, ward_id=ward_id,
                            password_hash=hash_password(settings.seed_password)))
        db.commit()
    print("Done. Accounts: admin, ward1-ward4 (password = SEED_PASSWORD). Change them before going live.")


if __name__ == "__main__":
    main()
