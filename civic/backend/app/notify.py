from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Notification, User


def notify(db: Session, user_ids, message: str, complaint_id: int | None = None) -> None:
    """Queue in-app notifications inside the caller's transaction (extend here for email/SMS)."""
    for uid in set(user_ids):
        db.add(Notification(user_id=uid, complaint_id=complaint_id, message=message[:300]))


def ward_officials(db: Session, ward_id: int) -> list[int]:
    return list(db.scalars(select(User.id).where(User.role == "authority", User.ward_id == ward_id,
                                                  User.is_active.is_(True))))
