from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://civic:civic@localhost:5432/civic"
    secret_key: str = "dev-only-change-me"
    access_token_minutes: int = 120
    cors_origins: str = "http://localhost:5173"
    seed_password: str = "change-me-123"

    # Image storage: local folder first, S3-compatible cloud storage later (STORAGE_BACKEND=s3)
    storage_backend: str = "local"
    upload_dir: str = "uploads"
    max_upload_mb: int = 8
    s3_bucket: str = ""
    s3_endpoint_url: str = ""
    s3_region: str = "ap-south-1"

    # AI
    model_path: str = "models/yolo11s_road.pt"  # YOLO11s damage detector
    severity_model_path: str = "models/severity_effnet_b0.pt"  # EfficientNet-B0 severity classifier
    ai_conf: float = 0.25

    duplicate_radius_m: int = 30  # reports this close to an existing one are shown as nearby history


settings = Settings()
