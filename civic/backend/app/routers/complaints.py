from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from geoalchemy2 import WKTElement
from geoalchemy2.shape import to_shape
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from .. import ai
from ..config import settings
from ..db import get_db
from ..models import Complaint, User, Ward
from ..notify import notify, ward_officials
from ..schemas import ComplaintDetail, ComplaintOut, ComplaintUpdate, MapPin, NearbyPin, Status
from ..security import current_user, require
from ..services import log_change, read_image, to_detail, to_out, visible_or_404, ward_for
from ..storage import get_storage

router = APIRouter(tags=["complaints"])


@router.post("/ai/analyse")
def analyse_photo(image: UploadFile = File(...), user: User = Depends(require("citizen"))):
    """Preview the AI result (type, severity, boxes) before the citizen submits. Nothing is saved."""
    return ai.analyse(read_image(image))


@router.post("/complaints", response_model=ComplaintDetail, status_code=201)
def create_complaint(
    image: UploadFile = File(...),
    lat: float = Form(..., ge=-90, le=90),
    lng: float = Form(..., ge=-180, le=180),
    description: str = Form(..., min_length=3, max_length=1000),
    user: User = Depends(require("citizen")),
    db: Session = Depends(get_db),
):
    img = read_image(image)
    ward_id = ward_for(db, lat, lng)
    if ward_id is None:
        raise HTTPException(422, "That location is outside the wards CIVIC covers")
    r = ai.analyse(img)
    c = Complaint(
        citizen_id=user.id, ward_id=ward_id, damage_type=r["damage_type"], severity=r["severity"],
        priority=r["severity"], status="Submitted", description=description.strip(),
        location=WKTElement(f"POINT({lng} {lat})", srid=4326), image_path=get_storage().save(img),
        ai_confidence=r["confidence"], ai_model=r["model"], ai_detections=r["detections"],
    )
    log_change(c, user, "Complaint submitted")
    db.add(c)
    db.flush()
    ward = db.get(Ward, ward_id)
    notify(db, [user.id], f"Report #{c.id} received and sent to {ward.name}.", c.id)
    notify(db, ward_officials(db, ward_id),
           f"New {c.severity.lower()}-severity report #{c.id} ({c.damage_type.lower()}) in {ward.name}.", c.id)
    db.commit()
    db.refresh(c)
    return to_detail(c)


@router.get("/complaints", response_model=list[ComplaintOut])
def list_complaints(
    status: Status | None = None,
    ward_id: int | None = None,  # admin only filter
    assigned_to_me: bool = False,
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Scoped by role: citizens see their own, authorities their ward, admins everything."""
    q = select(Complaint).options(joinedload(Complaint.ward), joinedload(Complaint.assignee)) \
        .order_by(Complaint.created_at.desc())
    if user.role == "citizen":
        q = q.where(Complaint.citizen_id == user.id)
    elif user.role == "authority":
        q = q.where(Complaint.ward_id == user.ward_id)
    elif ward_id:
        q = q.where(Complaint.ward_id == ward_id)
    if assigned_to_me:
        q = q.where(Complaint.assigned_to == user.id)
    if status:
        q = q.where(Complaint.status == status)
    return [to_out(c) for c in db.scalars(q.limit(limit).offset(offset))]


@router.get("/complaints/map", response_model=list[MapPin])
def public_map(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Anonymous pins for the public map: no photos, descriptions or reporter details."""
    return [{"id": c.id, "lat": (p := to_shape(c.location)).y, "lng": p.x, "damage_type": c.damage_type,
             "severity": c.severity, "status": c.status} for c in db.scalars(select(Complaint))]


@router.get("/complaints/nearby", response_model=list[NearbyPin])
def nearby(
    lat: float = Query(..., ge=-90, le=90), lng: float = Query(..., ge=-180, le=180),
    radius: int | None = Query(None, ge=1, le=500),
    user: User = Depends(current_user), db: Session = Depends(get_db),
):
    """Damage history around a point (PostGIS ST_DWithin), nearest first. Used to flag repeat reports."""
    point = func.ST_GeogFromText(f"SRID=4326;POINT({lng} {lat})")
    dist = func.ST_Distance(Complaint.location, point)
    rows = db.execute(
        select(Complaint, dist.label("d"))
        .where(func.ST_DWithin(Complaint.location, point, radius or settings.duplicate_radius_m))
        .order_by(dist).limit(20)
    ).all()
    return [{"id": c.id, "lat": (p := to_shape(c.location)).y, "lng": p.x, "damage_type": c.damage_type,
             "severity": c.severity, "status": c.status, "distance_m": round(d, 1)} for c, d in rows]


@router.get("/complaints/{cid}", response_model=ComplaintDetail)
def get_complaint(cid: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return to_detail(visible_or_404(db, user, cid))


@router.get("/complaints/{cid}/image")
def get_image(cid: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return get_storage().serve(visible_or_404(db, user, cid).image_path)


@router.patch("/complaints/{cid}", response_model=ComplaintDetail)
def update_complaint(
    cid: int, body: ComplaintUpdate,
    user: User = Depends(require("authority", "admin")), db: Session = Depends(get_db),
):
    """Verify, prioritise and update repairs. Authorities can only reach complaints in their own ward."""
    c = visible_or_404(db, user, cid)
    notes, changed, status_changed = [], False, False
    if body.priority and body.priority != c.priority:
        c.priority = body.priority
        notes.append(f"Priority set to {body.priority}")
        changed = True
    if body.status and body.status != c.status:
        c.status, changed, status_changed = body.status, True, True
    if body.note:
        notes.append(body.note.strip())
        changed = True
    if not changed:
        raise HTTPException(422, "Nothing to update")
    log_change(c, user, ". ".join(notes) or None)
    if status_changed:
        notify(db, [c.citizen_id], f"Your report #{c.id} is now: {c.status}.", c.id)
    db.commit()
    db.refresh(c)
    return to_detail(c)
