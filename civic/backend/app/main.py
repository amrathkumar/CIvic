import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routers import admin, auth, complaints, notifications, wards

log = logging.getLogger("civic")
if settings.secret_key.startswith(("dev-only", "change-me")):
    log.warning("SECRET_KEY is a placeholder. Set a real one in .env before deploying.")

app = FastAPI(title="CIVIC API", version="1.0.0",
              description="Road-damage reporting: citizens report, authorities repair, admins oversee.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)
for r in (auth.router, complaints.router, wards.router, notifications.router, admin.router):
    app.include_router(r)


@app.get("/health")
def health():
    return {"ok": True}
