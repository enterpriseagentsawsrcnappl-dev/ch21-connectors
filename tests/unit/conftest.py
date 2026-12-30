"""Shared fixtures. DNS is a fixed table: names outside it fail to resolve, so no real lookup runs."""

from __future__ import annotations

import pytest

from app.config import Settings
from app.main import build_container
from app.store import MemoryStore
from tests.unit.fake_upstream import FEED_HOST, TOKEN, FakeFeed

PUBLIC_IP = "93.184.216.34"
DNS: dict[str, list[str]] = {
    FEED_HOST: [PUBLIC_IP],
    "meta.approved.example": ["169.254.169.254"],
    "mixed.approved.example": [PUBLIC_IP, "10.0.0.7"],
    "internal.approved.example": ["10.0.0.5"],
}
APPROVED = ",".join(DNS)
SECRET_REF = "feed/demo"


def fake_resolver(host: str) -> list[str]:
    if host in DNS:
        return list(DNS[host])
    raise OSError(f"no such host in fake DNS: {host}")


class DictSecrets:
    def __init__(self, values: dict[str, str]) -> None:
        self.values = values

    def resolve(self, ref: str) -> str | None:
        return self.values.get(ref)


@pytest.fixture
def settings() -> Settings:
    return Settings(
        _env_file=None,
        approved_destinations=APPROVED,
        max_retries=2,
        retry_backoff_seconds=0,
        page_limit=2,
        max_pages_per_run=100,
    )


@pytest.fixture
def store() -> MemoryStore:
    return MemoryStore()


@pytest.fixture
def feed() -> FakeFeed:
    return FakeFeed()


@pytest.fixture
def container(settings: Settings, store: MemoryStore, feed: FakeFeed):
    return build_container(
        settings, store=store, transport=feed.transport(), resolver=fake_resolver,
        secrets=DictSecrets({SECRET_REF: TOKEN}),
    )


@pytest.fixture
def connectors(container):
    return container.connectors


@pytest.fixture
def account() -> str:
    return "acct-demo-001"


@pytest.fixture
def ready_connector(connectors, account):
    """A connector that passed its test and is enabled."""
    created = connectors.create(account, "demo-feed", f"https://{FEED_HOST}", "/v1/items", SECRET_REF)
    connectors.test(account, created["id"])
    return connectors.set_enabled(account, created["id"], True)
