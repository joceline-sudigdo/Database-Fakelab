"""Konfigurasi dari environment (.env di folder ai-service)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    database_url: str = os.getenv("DATABASE_URL", "")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    # Model kuota besar: semua pipeline (vision, atribut teks, ABSA, benchmark)
    gemini_model_lite: str = os.getenv("GEMINI_MODEL_LITE", "gemini-3.5-flash-lite")
    gemini_lite_rpm: int = _int("GEMINI_LITE_RPM", 15)
    gemini_lite_rpd: int = _int("GEMINI_LITE_RPD", 500)
    # Model kuota kecil: hanya narasi rekomendasi dan chat
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")
    gemini_rpm: int = _int("GEMINI_RPM", 5)
    gemini_rpd: int = _int("GEMINI_RPD", 20)
    internal_token: str = os.getenv("AI_INTERNAL_TOKEN", "")

    def rpm_for(self, model: str) -> int:
        return self.gemini_lite_rpm if model == self.gemini_model_lite else self.gemini_rpm


settings = Settings()
