"""Satu pintu untuk semua panggilan Gemini.

- Output selalu JSON yang divalidasi Pydantic.
- Retry 2x (jeda 2 s lalu 8 s) untuk error sementara / rate limit.
- Menghitung jumlah panggilan API (dicatat ke pipeline_runs.api_calls).
"""
from __future__ import annotations

import time
from typing import TypeVar

from pydantic import BaseModel

from app.config import settings

T = TypeVar("T", bound=BaseModel)

_client = None
api_calls = 0
RETRY_DELAYS = (2, 8)


class GeminiError(RuntimeError):
    pass


def _get_client():
    global _client
    if _client is None:
        if not settings.gemini_api_key:
            raise GeminiError("GEMINI_API_KEY belum diisi di ai-service/.env")
        from google import genai

        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


def _is_retryable(err: Exception) -> bool:
    """Coba ulang hanya untuk rate limit (429), error server (5xx), atau JSON rusak.
    Error 4xx lain (model salah, key salah) tidak akan sembuh dengan menunggu."""
    code = getattr(err, "code", None) or getattr(err, "status_code", None)
    if isinstance(code, int):
        return code == 429 or code >= 500
    return True


def generate_json(
    prompt: str,
    schema: type[T],
    images: list[bytes] | None = None,
    model: str | None = None,
    temperature: float = 0.1,
) -> T:
    """Kirim prompt (+ gambar JPEG opsional) dan kembalikan objek `schema`."""
    global api_calls
    from google.genai import types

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
        try:
            api_calls += 1
            resp = client.models.generate_content(
                model=model or settings.gemini_model, contents=parts, config=config
            )
            return schema.model_validate_json(resp.text)
        except Exception as err:  # noqa: BLE001 - SDK melempar banyak jenis error
            last_err = err
            if not _is_retryable(err):
                break
            if attempt < len(RETRY_DELAYS):
                time.sleep(RETRY_DELAYS[attempt])
    raise GeminiError(f"Gemini gagal setelah {len(RETRY_DELAYS) + 1} percobaan: {last_err}")


def reset_counter() -> int:
    """Kembalikan jumlah panggilan sejak reset terakhir, lalu nolkan."""
    global api_calls
    n, api_calls = api_calls, 0
    return n
