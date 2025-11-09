"""
Application configuration using pydantic-settings
Loads from environment variables and .env file
"""
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List
import os


class Settings(BaseSettings):
    """Application settings"""

    # Google Cloud Project
    gcp_project_id: str = "posturelyst"
    gcp_region: str = "asia-northeast1"

    # Secret Manager secret names (not the actual values)
    gemini_api_key_secret: str = "gemini-api-key"
    firebase_credentials_secret: str = "firebase-admin-key"

    # Actual secret values (loaded from Secret Manager or env vars)
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    firebase_credentials_path: str = os.getenv("FIREBASE_CREDENTIALS_PATH", "")

    # Pub/Sub
    pubsub_topic_degradation: str = "degradation-events"
    pubsub_push_audience: str | None = None
    pubsub_service_account: str | None = None

    # Cloud Storage
    gcs_bucket_tts: str = "posturelyst-tts-cache"

    # Application
    environment: str = "development"
    log_level: str = "INFO"
    rate_limit_per_hour: int = 100
    service_target: str = "api"  # "api" or "worker"

    # CORS
    allowed_origins: List[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://posture-frontend-*.run.app",
        "https://XXX.web.app",
        "https://XXX.firebaseapp.com"
    ]

    # Agent Configuration
    agent_timeout_seconds: int = 30
    llm_model: str = "gemini-2.5-flash"
    llm_model_analysis: str = "gemini-flash-lite-latest"
    analysis_model: str = "gemini-2.5-flash"  # For InsightsAgent and AI analysis
    tts_model: str = "gemini-2.5-flash-preview-tts"
    tts_voice: str = "Aoede"  # English female voice (Kore=Japanese, Aoede=English, Puck=neutral)

    # TTS Cache
    tts_cache_ttl_days: int = 90
    tts_signed_url_expiry_minutes: int = 5

    # Firestore TTL
    alert_ttl_days: int = 90
    feedback_ttl_days: int = 90

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False
    )


# Global settings instance
settings = Settings()
