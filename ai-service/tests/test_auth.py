from fastapi.testclient import TestClient
from app.main import app
from app.config import settings

client = TestClient(app)


def test_health_is_public():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"


def test_protected_route_rejects_missing_auth():
    res = client.get("/api/v1/agent/tools")
    assert res.status_code == 401


def test_protected_route_rejects_invalid_auth():
    res = client.get(
        "/api/v1/agent/tools",
        headers={"Authorization": "Bearer wrong_secret_token"},
    )
    assert res.status_code == 403


def test_protected_route_accepts_valid_auth():
    res = client.get(
        "/api/v1/agent/tools",
        headers={"Authorization": f"Bearer {settings.INTERNAL_API_SECRET}"},
    )
    assert res.status_code == 200
    assert res.json()["count"] == 12
