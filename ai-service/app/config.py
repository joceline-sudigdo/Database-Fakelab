"""Konfigurasi dari environment (.env di folder ai-service)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    database_url: str = os.getenv("DATABASE_URL", "")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")
    gemini_model_lite: str = os.getenv("GEMINI_MODEL_LITE", "gemini-3.5-flash-lite")
    internal_token: str = os.getenv("AI_INTERNAL_TOKEN", "")


settings = Settings()
