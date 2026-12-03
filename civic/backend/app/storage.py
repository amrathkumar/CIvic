"""Image storage. Local folder first; set STORAGE_BACKEND=s3 later to use S3-compatible cloud storage."""
import uuid
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from PIL import Image

from .config import settings

HEADERS = {"Cache-Control": "private, max-age=3600"}


def _new_key() -> str:
    now = datetime.now(timezone.utc)
    return f"{now:%Y/%m}/{uuid.uuid4().hex}.jpg"  # random name, never the user's filename


class LocalStorage:
    def save(self, img: Image.Image) -> str:
        key = _new_key()
        path = Path(settings.upload_dir) / key
        path.parent.mkdir(parents=True, exist_ok=True)
        img.save(path, "JPEG", quality=90)
        return key

    def serve(self, key: str):
        path = Path(settings.upload_dir) / key
        if not path.is_file():
            raise HTTPException(404, "Photo not found")
        return FileResponse(path, media_type="image/jpeg", headers=HEADERS)


class S3Storage:
    """Untested against a real bucket. Credentials come from the standard AWS_* environment variables."""

    def __init__(self):
        import boto3  # pip install -r requirements-cloud.txt

        self.client = boto3.client("s3", region_name=settings.s3_region,
                                   endpoint_url=settings.s3_endpoint_url or None)

    def save(self, img: Image.Image) -> str:
        key, buf = _new_key(), BytesIO()
        img.save(buf, "JPEG", quality=90)
        self.client.put_object(Bucket=settings.s3_bucket, Key=key, Body=buf.getvalue(), ContentType="image/jpeg")
        return key

    def serve(self, key: str):
        try:
            obj = self.client.get_object(Bucket=settings.s3_bucket, Key=key)
        except Exception:
            raise HTTPException(404, "Photo not found")
        return StreamingResponse(obj["Body"].iter_chunks(), media_type="image/jpeg", headers=HEADERS)


_storage = None


def get_storage():
    global _storage
    if _storage is None:
        _storage = S3Storage() if settings.storage_backend == "s3" else LocalStorage()
    return _storage
