"""Resumable, page-by-page sync. Acceptance: an interrupted sync resumes without duplicate records,
and no credential appears in logs or stored configuration."""

from __future__ import annotations

import json
import logging

import pytest

from app.config import Settings
from app.main import build_container
from app.store import MemoryStore
from app.tools import ConnectorError, Connectors, EnvSecretResolver
from tests.unit.conftest import DNS, SECRET_REF, fake_resolver
from tests.unit.fake_upstream import FEED_HOST, TOKEN, FakeFeed


def _sync(container, account: str, connector_id: str) -> dict:
    return container.sync.run(account, connector_id)


def test_sync_refuses_connector_that_is_not_enabled(container, connectors: Connectors, account: str) -> None:
    record = connectors.create(account, "demo", f"https://{FEED_HOST}", "/items", SECRET_REF)
    with pytest.raises(ConnectorError) as exc:
        _sync(container, account, record["id"])
    assert exc.value.status_code == 409


def test_sync_reads_every_page_and_completes(container, feed: FakeFeed, ready_connector: dict, account: str, store: MemoryStore) -> None:
    feed.requests.clear()  # ignore the connection-test read made by the fixture
    result = _sync(container, account, ready_connector["id"])
    assert result["status"] == "completed"
    assert result["pages"] == 3  # 5 items, 2 per page
    assert result["created"] == 5 and result["updated"] == 0 and result["unchanged"] == 0
    assert [r["cursor"] for r in feed.requests] == [None, "2", "4"]
    stored = container.connectors.get(account, ready_connector["id"])
    assert stored["cursor"] is None and stored["sync_state"] == "idle"
    assert len(store.list("document")) == 5


def test_cursor_is_saved_after_each_page(container, feed: FakeFeed, ready_connector: dict, account: str) -> None:
    container.settings.max_pages_per_run = 1
    first = _sync(container, account, ready_connector["id"])
    assert first["status"] == "paused"
    assert container.connectors.get(account, ready_connector["id"])["cursor"] == "2"
    container.settings.max_pages_per_run = 100
    feed.requests.clear()
    _sync(container, account, ready_connector["id"])
    assert feed.requests[0]["cursor"] == "2"  # the second run started at the saved cursor


def test_interrupted_sync_resumes_without_duplicate_records(container, feed: FakeFeed, ready_connector: dict,
                                                            account: str, store: MemoryStore, settings: Settings) -> None:
    # Page 2 fails on every attempt (no retries), so page 1 is committed and page 2 is not.
    settings.max_retries = 0
    feed.fail_at = {"2": 99}
    with pytest.raises(ConnectorError) as exc:
        _sync(container, account, ready_connector["id"])
    assert exc.value.status_code == 502
    stored = container.connectors.get(account, ready_connector["id"])
    assert stored["cursor"] == "2" and stored["sync_state"] == "failed"
    assert stored["last_sync"]["status"] == "failed" and stored["last_sync"]["pages"] == 1
    assert len(store.list("document")) == 2

    # The upstream recovers; the next run resumes at the saved cursor and writes only the rest.
    feed.fail_at = {}
    feed.requests.clear()
    result = _sync(container, account, ready_connector["id"])
    assert feed.requests[0]["cursor"] == "2"  # page 1 is not read again
    assert result["created"] == 3 and result["unchanged"] == 0
    docs = store.list("document")
    assert len(docs) == 5
    assert len({d["id"] for d in docs}) == 5  # no duplicate record ids


def test_rerun_after_success_creates_no_duplicates(container, ready_connector: dict, account: str, store: MemoryStore) -> None:
    _sync(container, account, ready_connector["id"])
    again = _sync(container, account, ready_connector["id"])
    assert again["created"] == 0 and again["updated"] == 0 and again["unchanged"] == 5
    assert len(store.list("document")) == 5


def test_transient_server_error_is_retried_inside_one_run(container, feed: FakeFeed, ready_connector: dict, account: str) -> None:
    feed.fail_at = {"2": 1}
    result = _sync(container, account, ready_connector["id"])
    assert result["status"] == "completed"
    assert result["created"] == 5


def test_records_carry_source_and_time_metadata(container, ready_connector: dict, account: str, store: MemoryStore) -> None:
    _sync(container, account, ready_connector["id"])
    doc = next(d for d in store.list("document") if d["source_item_id"] == "item-1")
    assert doc["source"] == "demo-feed"
    assert doc["source_uri"] == "connector://demo-feed/item-1"
    assert doc["source_updated_at"] == "2026-02-01T10:00:00+00:00"
    assert doc["ingested_at"].startswith("20")  # ISO timestamp of the write
    assert doc["account_id"] == account and doc["connector_id"] == ready_connector["id"]


def test_synced_bodies_are_masked_before_storage(container, ready_connector: dict, account: str, store: MemoryStore) -> None:
    _sync(container, account, ready_connector["id"])
    stored = json.dumps(store.list("document"))
    assert "tester1@example.test" not in stored
    assert "[EMAIL]" in stored


def test_sync_refuses_destination_that_became_private(container, ready_connector: dict, account: str, feed: FakeFeed) -> None:
    original = list(DNS[FEED_HOST])
    DNS[FEED_HOST] = ["10.0.0.9"]  # DNS now points the approved name at a private address
    feed.requests.clear()
    try:
        with pytest.raises(ConnectorError) as exc:
            _sync(container, account, ready_connector["id"])
        assert exc.value.code == "EGRESS_DENIED"
        assert feed.requests == []
        assert container.connectors.get(account, ready_connector["id"])["last_sync"]["status"] == "failed"
    finally:
        DNS[FEED_HOST] = original


def test_no_credential_in_logs_or_stored_configuration(monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
                                                       settings: Settings, store: MemoryStore, account: str) -> None:
    monkeypatch.setenv("CONNECTOR_SECRET_FEED_DEMO", TOKEN)  # the value lives only in the environment
    feed = FakeFeed()
    container = build_container(settings, store=store, transport=feed.transport(), resolver=fake_resolver, secrets=None)
    assert isinstance(container.connectors._fetcher._secrets, EnvSecretResolver)

    caplog.set_level(logging.DEBUG)
    record = container.connectors.create(account, "demo-feed", f"https://{FEED_HOST}", "/items", SECRET_REF)
    container.connectors.test(account, record["id"])
    container.connectors.set_enabled(account, record["id"], True)
    container.sync.run(account, record["id"])

    assert TOKEN not in caplog.text
    assert TOKEN not in json.dumps(store.list("connector"))
    assert TOKEN not in json.dumps(store.list("document"))
    assert any(r["authorization"] == f"Bearer {TOKEN}" for r in feed.requests)  # it was sent, only to the approved host
    assert {r["host"] for r in feed.requests} == {FEED_HOST}

