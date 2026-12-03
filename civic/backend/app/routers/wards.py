import json

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User, Ward
from ..security import current_user

router = APIRouter(tags=["wards"])


@router.get("/wards")
def wards(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """GeoJSON FeatureCollection, ready for Leaflet's L.geoJSON()."""
    rows = db.execute(select(Ward.id, Ward.name, func.ST_AsGeoJSON(Ward.boundary)).order_by(Ward.id)).all()
    return {"type": "FeatureCollection", "features": [
        {"type": "Feature", "id": i, "properties": {"id": i, "name": n}, "geometry": json.loads(g)}
        for i, n, g in rows]}
