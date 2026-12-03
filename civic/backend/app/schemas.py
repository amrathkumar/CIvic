from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Status = Literal["Submitted", "Verified", "In progress", "Resolved", "Rejected"]
Priority = Literal["Low", "Medium", "High"]
Role = Literal["citizen", "authority", "admin"]


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    username: str = Field(pattern=r"^[a-z0-9_.-]{3,32}$")
    password: str = Field(min_length=8, max_length=72)  # bcrypt ignores bytes past 72

    @field_validator("username", mode="before")
    @classmethod
    def _lower(cls, v):
        return v.strip().lower() if isinstance(v, str) else v


class OfficialIn(RegisterIn):
    ward_id: int


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    username: str
    role: Role
    ward_id: int | None
    is_active: bool = True


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class HistoryOut(BaseModel):
    status: Status
    note: str | None
    by: str
    changed_at: datetime


class ComplaintOut(BaseModel):
    id: int
    damage_type: str
    severity: str
    priority: Priority
    status: Status
    description: str
    lat: float
    lng: float
    ward_id: int
    ward_name: str
    assigned_to: int | None
    assigned_to_name: str | None
    image_url: str
    ai_confidence: float | None
    ai_model: str | None
    ai_detections: list[dict] | None
    created_at: datetime
    updated_at: datetime


class ComplaintDetail(ComplaintOut):
    history: list[HistoryOut]


class MapPin(BaseModel):
    id: int
    lat: float
    lng: float
    damage_type: str
    severity: str
    status: Status


class ComplaintUpdate(BaseModel):
    status: Status | None = None
    priority: Priority | None = None
    note: str | None = Field(default=None, max_length=500)


class AssignIn(BaseModel):
    ward_id: int | None = None
    assigned_to: int | None = None


class NearbyPin(MapPin):
    distance_m: float


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    complaint_id: int | None
    message: str
    is_read: bool
    created_at: datetime


class ActiveIn(BaseModel):
    is_active: bool
