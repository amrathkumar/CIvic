"""Load real ward boundaries from a GeoJSON file.  Run: python -m app.import_wards wards.geojson --name-key WARD_NAME

Wards are matched by name: existing ones get the new boundary, new names are created.
Use --prune to remove wards that are not in the file (e.g. the demo rectangles from app.seed); a ward that still
has complaints or officials is kept and reported, so no data is lost. Overlapping wards would make the lowest id win.
GeoJSON must be in WGS84 (EPSG:4326) lon/lat, as exported by most city open-data portals and QGIS.
"""
import argparse
import json

from geoalchemy2.shape import from_shape
from shapely.geometry import MultiPolygon, shape
from sqlalchemy import func, select

from .db import SessionLocal
from .models import Complaint, User, Ward


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file")
    ap.add_argument("--name-key", default="name", help="feature property that holds the ward name")
    ap.add_argument("--prune", action="store_true", help="delete wards missing from the file when nothing references them")
    args = ap.parse_args()
    features = json.load(open(args.file, encoding="utf-8"))["features"]
    with SessionLocal() as db:
        for f in features:
            if args.name_key not in f["properties"]:
                raise SystemExit(f'No property "{args.name_key}". Available: {", ".join(f["properties"])}. Use --name-key.')
            name = str(f["properties"][args.name_key]).strip()
            geom = shape(f["geometry"])
            if geom.geom_type == "Polygon":
                geom = MultiPolygon([geom])
            if geom.geom_type != "MultiPolygon":
                raise SystemExit(f"{name}: expected a polygon, got {geom.geom_type}")
            ward = db.scalar(select(Ward).where(Ward.name == name)) or Ward(name=name)
            ward.boundary = from_shape(geom, srid=4326)
            db.add(ward)
        db.flush()
        if args.prune:
            keep = {str(f["properties"][args.name_key]).strip() for f in features}
            for w in db.scalars(select(Ward).where(Ward.name.not_in(keep))):
                used = db.scalar(select(func.count()).select_from(Complaint).where(Complaint.ward_id == w.id)) \
                    + db.scalar(select(func.count()).select_from(User).where(User.ward_id == w.id))
                if used:
                    print(f"Kept {w.name!r}: {used} complaint/official record(s) still use it. Re-assign them, then prune again.")
                else:
                    db.delete(w)
                    print(f"Removed unused ward {w.name!r}")
        db.commit()
    print(f"Imported {len(features)} wards. Existing complaints keep their current ward until re-assigned.")


if __name__ == "__main__":
    main()
