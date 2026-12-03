from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from .config import settings


def _driver_url(url: str) -> str:
    """Hosts hand out plain postgres:// or postgresql:// URLs. Pin the psycopg2 driver we install,
    because newer SQLAlchemy versions would otherwise look for psycopg 3."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg2://" + url[len(prefix):]
    return url


# pool_pre_ping + pool_recycle: free cloud databases (Neon) sleep when idle and drop old
# connections, so check a connection before use and retire it after 5 minutes.
engine = create_engine(_driver_url(settings.database_url), pool_pre_ping=True, pool_recycle=300)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db():
    with SessionLocal() as db:
        yield db
