from io import BytesIO

from fastapi import HTTPException, UploadFile
from geoalchemy2.shape import to_shape
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .models import Complaint, StatusHistory, User, Ward

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


def read_image(upload: UploadFile) -> Image.Image:
    """Validate the upload, decode it, and drop all metadata (EXIF can hold GPS and device info)."""
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if upload.content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "Upload a JPEG, PNG or WebP photo")
    data = upload.file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(413, f"Photo must be smaller than {settings.max_upload_mb} MB")
    try:
        img = Image.open(BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(400, "That file is not a valid image")
    return ImageOps.exif_transpose(img).convert("RGB")


def ward_for(db: Session, lat: float, lng: float) -> int | None:
    point = func.ST_SetSRID(func.ST_MakePoint(lng, lat), 4326)
    return db.scalar(select(Ward.id).where(func.ST_Contains(Ward.boundary, point)))


def can_view(user: User, c: Complaint) -> bool:
    return (
        user.role == "admin"
        or (user.role == "citizen" and c.citizen_id == user.id)
        or (user.role == "authority" and c.ward_id == user.ward_id)
    )


def visible_or_404(db: Session, user: User, cid: int) -> Complaint:
    c = db.get(Complaint, cid)
    if c is None or not can_view(user, c):  # 404 either way, so ids of others' complaints stay private
        raise HTTPException(404, "Complaint not found")
    return c


def to_out(c: Complaint) -> dict:
    p = to_shape(c.location)
    return {
        "id": c.id, "damage_type": c.damage_type, "severity": c.severity, "priority": c.priority,
        "status": c.status, "description": c.description, "lat": p.y, "lng": p.x,
        "ward_id": c.ward_id, "ward_name": c.ward.name, "assigned_to": c.assigned_to,
        "assigned_to_name": c.assignee.name if c.assignee else None,
        "image_url": f"/complaints/{c.id}/image", "ai_confidence": c.ai_confidence,
        "ai_model": c.ai_model, "ai_detections": c.ai_detections,
        "created_at": c.created_at, "updated_at": c.updated_at,
    }


def to_detail(c: Complaint) -> dict:
    d = to_out(c)
    d["history"] = [{"status": h.status, "note": h.note, "by": h.actor.name, "changed_at": h.changed_at}
                    for h in c.history]
    return d


def log_change(c: Complaint, user: User, note: str | None) -> None:
    c.history.append(StatusHistory(changed_by=user.id, status=c.status, note=note))
