"""FastAPI ai-service (port 8001). Dipanggil oleh server, bukan langsung oleh browser."""
from __future__ import annotations

from fastapi import Depends, FastAPI, Header, HTTPException

from app.config import settings

app = FastAPI(title="FAKELAB ai-service", version="0.1.0")


def require_internal_token(x_internal_token: str | None = Header(default=None)) -> None:
    if not settings.internal_token or x_internal_token != settings.internal_token:
        raise HTTPException(status_code=401, detail="X-Internal-Token tidak valid")


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "gemini_key_set": bool(settings.gemini_api_key),
        "database_url_set": bool(settings.database_url),
    }


@app.get("/internal/ping", dependencies=[Depends(require_internal_token)])
def internal_ping() -> dict:
    return {"pong": True}
