"""HTTP API: status codes, validation, error envelope, OpenAPI, and the full connector flow over HTTP."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.store import MemoryStore
from tests.unit.conftest import SECRET_REF
from tests.unit.fake_upstream import FEED_HOST

ACCOUNT = {"X-Account-Id": "acct-demo-001"}
BODY = {"name": "demo-feed", "base_url": f"https://{FEED_HOST}", "path": "/v1/items", "secret_ref": SECRET_REF}


@pytest.fixture
def client(container):
    app.state.container = container
    return TestClient(app)


def test_liveness_and_readiness_are_public(client: TestClient) -> None:
    assert client.get("/health/live").json() == {"status": "ok"}
    ready = client.get("/health/ready").json()
    assert ready["store"] == "memory" and ready["secrets_provider"] == "env"


def test_routes_require_the_verified_account_header(client: TestClient) -> None:
    resp = client.get("/v1/connectors")
    assert resp.status_code == 401
    assert resp.json() == {"code": "UNAUTHENTICATED", "message": "X-Account-Id header is required"}


def test_create_returns_201_with_connector_record(client: TestClient) -> None:
    resp = client.post("/v1/connectors", json=BODY, headers=ACCOUNT)
    assert resp.status_code == 201
    out = resp.json()
    assert out["status"] == "configured" and out["secret_ref"] == SECRET_REF and out["sync_state"] == "idle"


def test_create_refuses_non_allowlisted_destination_with_error_envelope(client: TestClient) -> None:
    resp = client.post("/v1/connectors", json=BODY | {"base_url": "https://evil.example.net"}, headers=ACCOUNT)
    assert resp.status_code == 422
    assert resp.json()["code"] == "EGRESS_DENIED"


def test_create_rejects_a_credential_field(client: TestClient) -> None:
    resp = client.post("/v1/connectors", json=BODY | {"api_key": "AKIA-not-real"}, headers=ACCOUNT)
    assert resp.status_code == 422
    assert resp.json()["code"] == "VALIDATION_ERROR"
    assert "AKIA" not in resp.text


@pytest.mark.parametrize("patch", [{"name": ""}, {"path": "no-slash"}, {"secret_ref": "Bearer x"}, {"base_url": ""}])
def test_create_validation_errors_use_the_envelope(client: TestClient, patch: dict) -> None:
    resp = client.post("/v1/connectors", json=BODY | patch, headers=ACCOUNT)
    assert resp.status_code == 422
    assert set(resp.json()) == {"code", "message"}


def test_enable_before_test_returns_409(client: TestClient) -> None:
    cid = client.post("/v1/connectors", json=BODY, headers=ACCOUNT).json()["id"]
    resp = client.post(f"/v1/connectors/{cid}/enable", headers=ACCOUNT)
    assert resp.status_code == 409
    assert resp.json()["code"] == "CONFLICT"


def test_unknown_or_foreign_connector_is_404(client: TestClient) -> None:
    cid = client.post("/v1/connectors", json=BODY, headers=ACCOUNT).json()["id"]
    assert client.get(f"/v1/connectors/{cid}", headers={"X-Account-Id": "acct-other"}).status_code == 404
    assert client.get("/v1/connectors/no-such-id", headers=ACCOUNT).json()["code"] == "NOT_FOUND"


def test_full_flow_over_http_test_enable_sync_documents(client: TestClient) -> None:
    cid = client.post("/v1/connectors", json=BODY, headers=ACCOUNT).json()["id"]
    tested = client.post(f"/v1/connectors/{cid}/test", headers=ACCOUNT).json()
    assert tested["last_health"]["ok"] is True
    enabled = client.post(f"/v1/connectors/{cid}/enable", headers=ACCOUNT).json()
    assert enabled["status"] == "enabled"

    synced = client.post(f"/v1/connectors/{cid}/sync", headers=ACCOUNT)
    assert synced.status_code == 200
    assert synced.json()["status"] == "completed" and synced.json()["created"] == 5

    docs = client.get("/v1/documents", params={"connector_id": cid}, headers=ACCOUNT).json()
    assert len(docs) == 5 and docs[0]["source"] == "demo-feed"
    assert client.get("/v1/connectors", headers=ACCOUNT).json()[0]["cursor"] is None

    assert client.post(f"/v1/connectors/{cid}/disable", headers=ACCOUNT).json()["status"] == "disabled"


def test_sync_of_disabled_connector_is_409(client: TestClient) -> None:
    cid = client.post("/v1/connectors", json=BODY, headers=ACCOUNT).json()["id"]
    resp = client.post(f"/v1/connectors/{cid}/sync", headers=ACCOUNT)
    assert resp.status_code == 409


def test_failed_sync_returns_502_and_keeps_the_cursor(client: TestClient, container, feed) -> None:
    cid = client.post("/v1/connectors", json=BODY, headers=ACCOUNT).json()["id"]
    client.post(f"/v1/connectors/{cid}/test", headers=ACCOUNT)
    client.post(f"/v1/connectors/{cid}/enable", headers=ACCOUNT)
    container.settings.max_retries = 0
    feed.fail_at = {"2": 99}
    resp = client.post(f"/v1/connectors/{cid}/sync", headers=ACCOUNT)
    assert resp.status_code == 502
    assert resp.json()["code"] == "UPSTREAM_ERROR"
    assert "resume later" in resp.json()["message"]
    assert client.get(f"/v1/connectors/{cid}", headers=ACCOUNT).json()["cursor"] == "2"


def test_demo_feed_serves_pages_without_the_account_header(client: TestClient) -> None:
    first = client.get("/demo/feed/items", params={"limit": 5}).json()
    assert len(first["items"]) == 5 and first["next_cursor"] == "5"
    last = client.get("/demo/feed/items", params={"cursor": "10", "limit": 5}).json()
    assert len(last["items"]) == 2 and last["next_cursor"] is None


def test_demo_feed_rejects_bad_cursor(client: TestClient) -> None:
    resp = client.get("/demo/feed/items", params={"cursor": "999"})
    assert resp.status_code == 400
    assert resp.json()["code"] == "VALIDATION_ERROR"


def test_openapi_documents_every_route_with_tags_and_summaries(client: TestClient) -> None:
    spec = client.get("/openapi.json").json()
    assert client.get("/docs").status_code == 200
    operations = [(path, method, op) for path, item in spec["paths"].items() for method, op in item.items()]
    assert len(operations) == 11  # every route in main.py
    for path, method, op in operations:
        assert op.get("summary"), f"{method} {path} has no summary"
        assert op.get("tags"), f"{method} {path} has no tags"
    assert "ConnectorOut" in spec["components"]["schemas"]


def test_store_put_copies_records_so_callers_cannot_mutate_state() -> None:
    store = MemoryStore()
    original = {"id": "r1", "nested": {"v": 1}}
    store.put("connector", original)
    original["nested"]["v"] = 99
    assert store.get("connector", "r1")["nested"]["v"] == 1
    fetched = store.get("connector", "r1")
    fetched["nested"]["v"] = 5
    assert store.get("connector", "r1")["nested"]["v"] == 1
    assert store.get("connector", "missing") is None
    assert len(store.list("connector")) == 1
