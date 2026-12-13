"""Application settings. All secrets come from environment variables (server-only)."""
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    _backend_dir = Path(__file__).resolve().parents[1]
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env", ".env.local", "../.env.local", str(_backend_dir / ".env"), str(_backend_dir / ".env.local")),
        extra="ignore",
    )

    app_name: str = "Plateforme d'inclusion éducative"
    environment: Literal["development", "test", "production"] = "development"

    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_secret_key: str = ""

    # External AI workstream integration.
    # "live"  -> HTTP calls to AI_SERVICE_BASE_URL (errors surface as failed states, never silent demo).
    # "demo"  -> clearly labelled local fixtures (provenance = demo_fixture).
    ai_mode: Literal["live", "demo"] = "demo"
    ai_service_base_url: str = "http://localhost:8100"
    ai_service_api_key: str = ""
    ai_service_timeout_s: float = 60.0
    ai_contract_version: str = "v1"


    frontend_origin: str = "http://localhost:3000"
    invitation_ttl_hours: int = 168
    max_upload_bytes: int = 10 * 1024 * 1024
    progression_independent_successes: int = 3  # displayed policy parameter (AI service owns the rule)


@lru_cache
def get_settings() -> Settings:
    return Settings()
