from fastapi.testclient import TestClient

from app import main


def test_health():
    resp = TestClient(main.app).get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_internal_ping_requires_token(monkeypatch):
    monkeypatch.setattr(main, "settings", main.settings.__class__(internal_token="rahasia"))
    client = TestClient(main.app)
    assert client.get("/internal/ping").status_code == 401
    assert client.get("/internal/ping", headers={"X-Internal-Token": "salah"}).status_code == 401
    assert client.get("/internal/ping", headers={"X-Internal-Token": "rahasia"}).status_code == 200
