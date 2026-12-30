"""Egress allowlist. Acceptance: a request to a non-allowlisted host is refused in 100% of tests."""

from __future__ import annotations

import pytest

from app.config import Settings
from app.tools import ConnectorError, HttpJsonFetcher, check_destination
from tests.unit.conftest import APPROVED, DictSecrets, fake_resolver
from tests.unit.fake_upstream import FEED_HOST, FakeFeed


def _settings(**overrides) -> Settings:
    return Settings(_env_file=None, approved_destinations=APPROVED, **overrides)


def _denied(url: str, settings: Settings) -> ConnectorError:
    with pytest.raises(ConnectorError) as exc:
        check_destination(url, settings, fake_resolver)
    assert exc.value.status_code == 422
    assert exc.value.code == "EGRESS_DENIED"
    return exc.value


def test_approved_https_host_is_allowed() -> None:
    assert check_destination(f"https://{FEED_HOST}/v1/items", _settings(), fake_resolver) == FEED_HOST


def test_host_match_is_case_insensitive() -> None:
    assert check_destination("https://FEED.Approved.Example/v1", _settings(), fake_resolver) == FEED_HOST


@pytest.mark.parametrize("url", [
    "https://evil.example.net/x",                        # not on the list at all
    "https://feed.approved.example.evil.net/x",          # approved name as a prefix
    "https://internal.approved.example.attacker.test/x", # approved name as a prefix, other host
    "https://feed.approved.example@evil.net/x",          # userinfo trick: the host is evil.net
    "https://api.approved.example/x",                    # look-alike sibling host
    "https://169.254.169.254/latest/meta-data/",         # cloud metadata by IP literal
    "https://127.0.0.1/admin",                           # loopback by IP literal
    "https://10.0.0.5/internal",                         # private by IP literal
    "https://[::1]/admin",                               # IPv6 loopback
    "ftp://feed.approved.example/items",                 # wrong scheme
    "file:///etc/passwd",                                # no host
    "not a url at all",                                  # no scheme, no host
])
def test_non_allowlisted_host_is_refused(url: str) -> None:
    _denied(url, _settings(allow_private_egress=True))


def test_empty_allowlist_denies_everything() -> None:
    with pytest.raises(ConnectorError) as exc:
        check_destination(f"https://{FEED_HOST}/v1", Settings(_env_file=None, approved_destinations=""), fake_resolver)
    assert exc.value.code == "EGRESS_DENIED"


def test_plain_http_refused_unless_private_egress_is_enabled() -> None:
    _denied(f"http://{FEED_HOST}/v1", _settings())
    assert check_destination(f"http://{FEED_HOST}/v1", _settings(allow_private_egress=True), fake_resolver) == FEED_HOST


def test_link_local_metadata_refused_even_with_private_egress() -> None:
    settings = _settings(allow_private_egress=True)
    with pytest.raises(ConnectorError) as exc:
        check_destination("https://meta.approved.example/", settings, fake_resolver)
    assert "Link-local" in exc.value.message


def test_private_address_refused_by_default() -> None:
    _denied("https://internal.approved.example/", _settings())


def test_private_address_allowed_only_with_private_egress() -> None:
    assert check_destination("https://internal.approved.example/", _settings(allow_private_egress=True), fake_resolver)


def test_host_resolving_to_any_private_address_is_refused() -> None:
    _denied("https://mixed.approved.example/", _settings())


def test_unresolvable_approved_host_is_refused() -> None:
    settings = _settings()
    settings.approved_destinations = "ghost.approved.example"
    with pytest.raises(ConnectorError) as exc:
        check_destination("https://ghost.approved.example/", settings, fake_resolver)
    assert exc.value.code == "EGRESS_DENIED"


def test_fetch_checks_egress_before_any_request(feed: FakeFeed) -> None:
    fetcher = HttpJsonFetcher(_settings(), DictSecrets({}), transport=feed.transport(), resolver=fake_resolver)
    config = {"base_url": "https://evil.example.net", "path": "/items", "secret_ref": None}
    with pytest.raises(ConnectorError):
        fetcher.get_page(config, None)
    assert feed.requests == []  # the upstream never saw the request


def test_redirects_are_not_followed(settings: Settings) -> None:
    feed = FakeFeed(redirect_to="https://evil.example.net/steal")
    fetcher = HttpJsonFetcher(settings, DictSecrets({"feed/demo": "t"}), transport=feed.transport(), resolver=fake_resolver,
                              sleep=lambda _s: None)
    config = {"base_url": f"https://{FEED_HOST}", "path": "/items", "secret_ref": "feed/demo"}
    with pytest.raises(ConnectorError) as exc:
        fetcher.get_page(config, None)
    assert exc.value.message == "Upstream returned HTTP 302"
    assert [r["host"] for r in feed.requests] == [FEED_HOST]  # the redirect target was never called
