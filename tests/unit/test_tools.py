"""Connector lifecycle: create, test, enable, scoping, secrets and the fetcher's failure handling."""

from __future__ import annotations

import pytest

from app.config import Settings
from app.store import MemoryStore
from app.tools import (
    ConnectorError,
    Connectors,
    EnvSecretResolver,
    HttpJsonFetcher,
    ingest_items,
    mask_text,
)
from tests.unit.conftest import APPROVED, SECRET_REF, DictSecrets, fake_resolver
from tests.unit.fake_upstream import FEED_HOST, TOKEN, FakeFeed

BASE = f"https://{FEED_HOST}"


def test_mask_text_removes_email_phone_and_card_numbers() -> None:
    raw = "Mail jane.doe@example.test, call 555-010-0199 or (555) 010 0101, card 4111 1111 1111 1111."
    masked = mask_text(raw)
    assert "jane.doe@example.test" not in masked
    assert "555-010-0199" not in masked
    assert "4111 1111 1111 1111" not in masked
    assert "[EMAIL]" in masked and "[PHONE]" in masked and "[CARD]" in masked


def test_mask_text_leaves_plain_text_alone() -> None:
    assert mask_text("Reset the password from the login page.") == "Reset the password from the login page."


def test_create_connector_to_approved_destination(connectors: Connectors, account: str) -> None:
    record = connectors.create(account, "demo-feed", BASE, "/v1/items", SECRET_REF)
    assert record["status"] == "configured"
    assert record["config"] == {"base_url": BASE, "path": "/v1/items", "secret_ref": SECRET_REF}
    assert record["cursor"] is None and record["last_health"] is None


def test_create_refuses_non_allowlisted_destination(connectors: Connectors, account: str, store: MemoryStore) -> None:
    with pytest.raises(ConnectorError) as exc:
        connectors.create(account, "bad", "https://evil.example.net", "/items")
    assert exc.value.code == "EGRESS_DENIED"
    assert store.list("connector") == []


@pytest.mark.parametrize("kwargs", [
    {"name": "Bad Name"},
    {"name": "x" * 81},
    {"path": "items"},
    {"path": "/items?token=1"},
    {"secret_ref": "Bearer abc123"},
])
def test_create_rejects_invalid_fields(connectors: Connectors, account: str, kwargs: dict) -> None:
    args = {"name": "demo", "base_url": BASE, "path": "/items", "secret_ref": None} | kwargs
    with pytest.raises(ConnectorError) as exc:
        connectors.create(account, **args)
    assert exc.value.status_code == 422 and exc.value.code == "VALIDATION_ERROR"


def test_create_rejects_duplicate_name(connectors: Connectors, account: str) -> None:
    connectors.create(account, "demo", BASE, "/items")
    with pytest.raises(ConnectorError) as exc:
        connectors.create(account, "demo", BASE, "/items")
    assert exc.value.status_code == 409


def test_create_enforces_account_quota(connectors: Connectors, account: str) -> None:
    for n in range(5):
        connectors.create(account, f"feed-{n}", BASE, "/items")
    with pytest.raises(ConnectorError) as exc:
        connectors.create(account, "feed-5", BASE, "/items")
    assert exc.value.status_code == 429 and exc.value.code == "QUOTA_EXCEEDED"


def test_failed_connection_test_prevents_enabling(connectors: Connectors, account: str) -> None:
    # secret_ref has no value in the secrets store, so the test read fails and must block enabling.
    record = connectors.create(account, "demo", BASE, "/items", "feed/missing")
    tested = connectors.test(account, record["id"])
    assert tested["last_health"]["ok"] is False
    assert tested["last_health"]["message"] == "SECRET_NOT_FOUND"
    with pytest.raises(ConnectorError) as exc:
        connectors.set_enabled(account, record["id"], True)
    assert exc.value.status_code == 409


def test_enabling_without_any_test_is_refused(connectors: Connectors, account: str) -> None:
    record = connectors.create(account, "demo", BASE, "/items", SECRET_REF)
    with pytest.raises(ConnectorError) as exc:
        connectors.set_enabled(account, record["id"], True)
    assert exc.value.code == "CONFLICT"


def test_passing_test_then_enable_updates_status(connectors: Connectors, account: str) -> None:
    record = connectors.create(account, "demo", BASE, "/items", SECRET_REF)
    tested = connectors.test(account, record["id"])
    assert tested["last_health"]["ok"] is True
    assert tested["last_health"]["message"] == "2 items reachable"
    enabled = connectors.set_enabled(account, record["id"], True)
    assert enabled["status"] == "enabled"
    assert connectors.set_enabled(account, record["id"], False)["status"] == "disabled"


def test_failed_retest_of_enabled_connector_marks_it_in_error(connectors: Connectors, account: str,
                                                              ready_connector: dict, container) -> None:
    container.connectors._fetcher._secrets.values.clear()  # the credential disappears
    after = connectors.test(account, ready_connector["id"])
    assert after["status"] == "error"
    assert after["last_health"]["ok"] is False


def test_connectors_are_scoped_to_the_verified_account(connectors: Connectors, account: str) -> None:
    record = connectors.create(account, "demo", BASE, "/items")
    assert connectors.list("acct-other") == []
    with pytest.raises(ConnectorError) as exc:
        connectors.get("acct-other", record["id"])
    assert exc.value.status_code == 404


def test_secret_value_never_appears_in_record_or_error(connectors: Connectors, account: str) -> None:
    record = connectors.create(account, "demo", BASE, "/items", "feed/missing")
    tested = connectors.test(account, record["id"])
    assert "feed/missing" in str(record["config"])  # the reference is stored
    assert TOKEN not in str(tested) and TOKEN not in str(record)


def test_env_secret_resolver_maps_reference_to_variable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CONNECTOR_SECRET_FEED_DEMO", "value-from-env")
    assert EnvSecretResolver().resolve("feed/demo") == "value-from-env"
    assert EnvSecretResolver().resolve("feed/none") is None


def test_fetcher_retries_server_error_then_succeeds(settings: Settings) -> None:
    feed = FakeFeed()
    feed.fail_at = {"": 1}  # first attempt on the first page gets HTTP 503
    fetcher = HttpJsonFetcher(settings, DictSecrets({SECRET_REF: TOKEN}), transport=feed.transport(),
                              resolver=fake_resolver, sleep=lambda _s: None)
    page = fetcher.get_page({"base_url": BASE, "path": "/items", "secret_ref": SECRET_REF}, None)
    assert len(page["items"]) == 2
    assert len(feed.requests) == 2


def test_fetcher_gives_up_after_bounded_retries(settings: Settings) -> None:
    feed = FakeFeed()
    feed.fail_at = {"": 10}
    fetcher = HttpJsonFetcher(settings, DictSecrets({SECRET_REF: TOKEN}), transport=feed.transport(),
                              resolver=fake_resolver, sleep=lambda _s: None)
    with pytest.raises(ConnectorError) as exc:
        fetcher.get_page({"base_url": BASE, "path": "/items", "secret_ref": SECRET_REF}, None)
    assert exc.value.code == "UPSTREAM_ERROR"
    assert len(feed.requests) == settings.max_retries + 1


def test_client_error_is_not_retried(settings: Settings) -> None:
    feed = FakeFeed(token="a-different-token")  # every call is answered with HTTP 401
    fetcher = HttpJsonFetcher(settings, DictSecrets({SECRET_REF: TOKEN}), transport=feed.transport(),
                              resolver=fake_resolver, sleep=lambda _s: None)
    with pytest.raises(ConnectorError) as exc:
        fetcher.get_page({"base_url": BASE, "path": "/items", "secret_ref": SECRET_REF}, None)
    assert exc.value.message == "Upstream returned HTTP 401"
    assert len(feed.requests) == 1


@pytest.mark.parametrize("handler_body", [
    b"<html>not json</html>",
    b'{"items": "not-a-list"}',
    b'{"items": [{"title": "no id"}]}',
    b'{"items": [], "next_cursor": 7}',
])
def test_malformed_pages_are_rejected(settings: Settings, handler_body: bytes) -> None:
    import httpx

    transport = httpx.MockTransport(lambda request: httpx.Response(200, content=handler_body))
    fetcher = HttpJsonFetcher(settings, DictSecrets({SECRET_REF: TOKEN}), transport=transport, resolver=fake_resolver)
    with pytest.raises(ConnectorError) as exc:
        fetcher.get_page({"base_url": BASE, "path": "/items", "secret_ref": SECRET_REF}, None)
    assert exc.value.code == "UPSTREAM_ERROR"


def test_ingest_is_idempotent_for_repeated_items() -> None:
    store = MemoryStore()
    connector = {"id": "c1", "account_id": "a1", "name": "demo"}
    items = [{"id": "x", "title": "T", "body": "B", "updated_at": "2026-02-01T00:00:00+00:00"}]
    first = ingest_items(store, connector, items, "2026-03-01T00:00:00+00:00")
    second = ingest_items(store, connector, items, "2026-03-02T00:00:00+00:00")
    assert first == {"created": 1, "updated": 0, "unchanged": 0}
    assert second == {"created": 0, "updated": 0, "unchanged": 1}
    assert len(store.list("document")) == 1
