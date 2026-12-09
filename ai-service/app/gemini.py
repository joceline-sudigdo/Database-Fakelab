"""Satu pintu untuk semua panggilan Gemini.

- Dua kegunaan, dua model (kuota free tier sangat berbeda):
    purpose="pipeline" (default) -> GEMINI_MODEL_LITE: vision, atribut, ABSA, benchmark
    purpose="narasi"             -> GEMINI_MODEL:      narasi rekomendasi, chat
- Pembatas kecepatan per model: jeda minimal 60/RPM detik (+10%) antar panggilan,
  dan berhenti sebelum melewati batas RPD harian.
- Output selalu JSON yang divalidasi Pydantic.
- Coba ulang 2x hanya untuk error sementara (429 / 5xx / JSON rusak).
- Menghitung jumlah panggilan API (dicatat ke pipeline_runs.api_calls).
"""
from __future__ import annotations

import threading
import time
from datetime import date
from typing import Callable, Literal, TypeVar

from pydantic import BaseModel

from app.config import settings

T = TypeVar("T", bound=BaseModel)
Purpose = Literal["pipeline", "narasi"]

_client = None
api_calls = 0
RETRY_DELAYS = (2, 8)
SAFETY_MARGIN = 1.1  # jeda 10% lebih lama dari batas RPM


class GeminiError(RuntimeError):
    pass


class DailyQuotaExceeded(GeminiError):
    """Batas RPD model ini sudah tercapai hari ini. Lanjutkan besok atau pakai model lain."""


class RateLimiter:
    """Menjaga jeda antar panggilan dan jumlah panggilan harian per model.

    Hitungan harian disimpan di memori proses: cukup untuk satu run pipeline.
    `clock`, `sleep`, dan `today` bisa diganti saat tes.
    """

    def __init__(
        self,
        rpm_for: Callable[[str], int],
        rpd_for: Callable[[str], int],
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
        today: Callable[[], date] = date.today,
    ) -> None:
        self._rpm_for, self._rpd_for = rpm_for, rpd_for
        self._clock, self._sleep, self._today = clock, sleep, today
        self._last: dict[str, float] = {}
        self._daily: dict[str, tuple[date, int]] = {}
        self._lock = threading.Lock()

    def interval(self, model: str) -> float:
        rpm = max(self._rpm_for(model), 1)
        return 60.0 / rpm * SAFETY_MARGIN

    def used_today(self, model: str) -> int:
        day, n = self._daily.get(model, (self._today(), 0))
        return n if day == self._today() else 0

    def acquire(self, model: str) -> None:
        """Tunggu sampai boleh memanggil `model`, lalu catat panggilannya."""
        with self._lock:
            limit = self._rpd_for(model)
            used = self.used_today(model)
            if used >= limit:
                raise DailyQuotaExceeded(
                    f"Batas harian {model} tercapai ({used}/{limit}). Lanjutkan besok."
                )
            last = self._last.get(model)
            if last is not None:
                wait = self.interval(model) - (self._clock() - last)
                if wait > 0:
                    self._sleep(wait)
            self._last[model] = self._clock()
            self._daily[model] = (self._today(), used + 1)


def _rpd_for(model: str) -> int:
    return settings.gemini_lite_rpd if model == settings.gemini_model_lite else settings.gemini_rpd


limiter = RateLimiter(rpm_for=lambda m: settings.rpm_for(m), rpd_for=_rpd_for)


def model_for(purpose: Purpose) -> str:
    return settings.gemini_model if purpose == "narasi" else settings.gemini_model_lite


def _get_client():
    global _client
    if _client is None:
        if not settings.gemini_api_key:
            raise GeminiError("GEMINI_API_KEY belum diisi di ai-service/.env")
        from google import genai

        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


def _status_code(err: Exception) -> int | None:
    code = getattr(err, "code", None) or getattr(err, "status_code", None)
    return code if isinstance(code, int) else None


def _is_retryable(err: Exception) -> bool:
    """Coba ulang hanya untuk rate limit (429), error server (5xx), atau JSON rusak.
    Error 4xx lain (model salah, key salah) tidak akan sembuh dengan menunggu."""
    code = _status_code(err)
    if code is not None:
        return code == 429 or code >= 500
    return True


def generate_json(
    prompt: str,
    schema: type[T],
    images: list[bytes] | None = None,
    purpose: Purpose = "pipeline",
    model: str | None = None,
    temperature: float = 0.1,
) -> T:
    """Kirim prompt (+ gambar JPEG opsional) dan kembalikan objek `schema`.

    `purpose` memilih model; `model` hanya untuk menimpa secara eksplisit (mis. eksperimen).
    """
    global api_calls
    from google.genai import types

    chosen = model or model_for(purpose)
    client = _get_client()
    parts = [types.Part.from_bytes(data=b, mime_type="image/jpeg") for b in (images or [])]
    parts.append(prompt)
    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=schema,
        temperature=temperature,
    )

    last_err: Exception | None = None
    for attempt in range(len(RETRY_DELAYS) + 1):
        limiter.acquire(chosen)  # bisa melempar DailyQuotaExceeded -> tidak dicoba ulang
        try:
            api_calls += 1
            resp = client.models.generate_content(model=chosen, contents=parts, config=config)
            return schema.model_validate_json(resp.text)
        except Exception as err:  # noqa: BLE001 - SDK melempar banyak jenis error
            last_err = err
            if not _is_retryable(err):
                break
            if attempt < len(RETRY_DELAYS):
                delay = RETRY_DELAYS[attempt]
                if _status_code(err) == 429:  # kena RPM: tunggu minimal satu jeda penuh
                    delay = max(delay, limiter.interval(chosen))
                time.sleep(delay)
    raise GeminiError(f"Gemini ({chosen}) gagal: {last_err}")


def reset_counter() -> int:
    """Kembalikan jumlah panggilan sejak reset terakhir, lalu nolkan."""
    global api_calls
    n, api_calls = api_calls, 0
    return n
