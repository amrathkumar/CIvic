from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Complaint, User, Ward
from ..notify import notify
from ..schemas import ActiveIn, AssignIn, ComplaintDetail, OfficialIn, UserOut
from ..security import hash_password, require
from ..services import log_change, to_detail, visible_or_404

router = APIRouter(prefix="/admin", tags=["admin"])


@router.post("/officials", response_model=UserOut, status_code=201)
def create_official(body: OfficialIn, admin: User = Depends(require("admin")), db: Session = Depends(get_db)):
    if db.get(Ward, body.ward_id) is None:
        raise HTTPException(422, "Unknown ward")
    if db.scalar(select(User.id).where(User.username == body.username)):
        raise HTTPException(409, "That username is taken")
    user = User(name=body.name.strip(), username=body.username, role="authority",
                ward_id=body.ward_id, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    return user


@router.get("/officials", response_model=list[UserOut])
def list_officials(admin: User = Depends(require("admin")), db: Session = Depends(get_db)):
    return db.scalars(select(User).where(User.role == "authority").order_by(User.ward_id, User.name)).all()


@router.patch("/officials/{uid}", response_model=UserOut)
def set_official_active(uid: int, body: ActiveIn, admin: User = Depends(require("admin")),
                        db: Session = Depends(get_db)):
    user = db.get(User, uid)
    if user is None or user.role != "authority":
        raise HTTPException(404, "Official not found")
    user.is_active = body.is_active
    db.commit()
    return user


@router.patch("/complaints/{cid}/assign", response_model=ComplaintDetail)
def assign(cid: int, body: AssignIn, admin: User = Depends(require("admin")), db: Session = Depends(get_db)):
    c = visible_or_404(db, admin, cid)
    notes, assigned = [], None
    if body.ward_id is not None and body.ward_id != c.ward_id:
        ward = db.get(Ward, body.ward_id)
        if ward is None:
            raise HTTPException(422, "Unknown ward")
        c.ward_id, c.assigned_to = ward.id, None  # a new ward needs a new official
        db.flush()
        db.refresh(c)
        notes.append(f"Moved to {ward.name}")
    if body.assigned_to is not None:
        official = db.get(User, body.assigned_to)
        if (not official or official.role != "authority" or not official.is_active
                or official.ward_id != c.ward_id):
            raise HTTPException(422, "Pick an active official who works in this complaint's ward")
        c.assigned_to, assigned = official.id, official
        notes.append(f"Assigned to {official.name}")
    if not notes:
        raise HTTPException(422, "Nothing to update")
    log_change(c, admin, ". ".join(notes))
    if assigned:
        notify(db, [assigned.id], f"Report #{c.id} was assigned to you.", c.id)
    db.commit()
    db.refresh(c)
    return to_detail(c)


@router.get("/stats")
def stats(admin: User = Depends(require("admin")), db: Session = Depends(get_db)):
    def grouped(col):
        return dict(db.execute(select(col, func.count()).group_by(col)).all())

    by_status = grouped(Complaint.status)
    by_ward = dict(db.execute(
        select(Ward.name, func.count(Complaint.id))
        .join(Complaint, Complaint.ward_id == Ward.id, isouter=True).group_by(Ward.name).order_by(Ward.name)
    ).all())
    return {"total": sum(by_status.values()), "by_status": by_status, "by_ward": by_ward,
            "by_severity": grouped(Complaint.severity), "by_type": grouped(Complaint.damage_type)}
