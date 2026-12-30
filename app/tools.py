"""Plain-Python tools. This is the only place with side effects: outbound HTTP, secret reads,
store writes. REST routes and MCP tools both call these functions.

Scope comes from the verified account id the gateway sets (X-Account-Id), never from a body.
"""

from __future__ import annotations

import hashlib
import ipaddress
import logging
import os
import re
import socket
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, NoReturn, Protocol
from urllib.parse import urlsplit

import httpx

from app.config import Settings
from app.store import Store

log = logging.getLogger("connectors")

KIND_CONNECTOR = "connector"
KIND_DOCUMENT = "document"
CONNECTOR_KIND = "http_json"
MAX_CONNECTORS_PER_ACCOUNT = 5

Resolver = Callable[[str], list[str]]


class ConnectorError(Exception):
    """A failure with an HTTP status, a stable code and a message that never contains a credential."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------- egress control ----------

def system_resolver(host: str) -> list[str]:
    infos = socket.getaddrinfo(host, None)
    return sorted({info[4][0] for info in infos})


def _deny(message: str) -> NoReturn:
    raise ConnectorError(422, "EGRESS_DENIED", message)


def _resolve(host: str, resolver: Resolver) -> list[str]:
    try:
        ipaddress.ip_address(host)
        return [host]  # an IP literal resolves to itself
    except ValueError:
        pass
    try:
        addresses = resolver(host)
    except OSError:
        _deny("Destination host could not be resolved")
    if not addresses:
        _deny("Destination host could not be resolved")
    return addresses


def check_destination(url: str, settings: Settings, resolver: Resolver = system_resolver) -> str:
    """Return the host if the URL may be called; raise EGRESS_DENIED otherwise.

    Order of checks: scheme, approved host list (deny by default), then every resolved address.
    Link-local addresses (cloud metadata lives at 169.254.169.254) are refused in every setting.
    Private, loopback and reserved addresses are refused unless allow_private_egress is set.
    """
    try:
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
    except ValueError:
        _deny("URL could not be parsed")
    if parts.scheme not in ("https", "http"):
        _deny("Only http(s) destinations are allowed")
    if not host:
        _deny("URL has no host")
    if parts.scheme == "http" and not settings.allow_private_egress:
        _deny("Plain http destinations are not allowed")
    if host not in settings.approved_hosts:
        _deny("Destination host is not on the approved egress allowlist")
    for raw in _resolve(host, resolver):
        ip = ipaddress.ip_address(raw)
        if ip.version == 6 and ip.ipv4_mapped is not None:
            ip = ip.ipv4_mapped
        if ip.is_link_local or ip.is_unspecified:
            _deny("Link-local and metadata addresses are never allowed")
        private = ip.is_private or ip.is_loopback or ip.is_multicast or ip.is_reserved
        if private and not settings.allow_private_egress:
            _deny("Destination resolves to a private address")
    return host


# ---------- secrets (references only; values are read at call time and never stored) ----------

class SecretResolver(Protocol):
    def resolve(self, ref: str) -> str | None: ...


class EnvSecretResolver:
    """Local provider. The reference `demo/feed` maps to the variable CONNECTOR_SECRET_DEMO_FEED."""

    def resolve(self, ref: str) -> str | None:
        name = "CONNECTOR_SECRET_" + re.sub(r"[^A-Za-z0-9]", "_", ref).upper()
        return os.environ.get(name)


class AwsSecretsManagerResolver:
    """AWS adapter (AWS Secrets Manager). Not exercised by the offline tests."""

    def __init__(self, region: str) -> None:
        import boto3

        self._client = boto3.client("secretsmanager", region_name=region)

    def resolve(self, ref: str) -> str | None:
        return self._client.get_secret_value(SecretId=ref)["SecretString"]


def build_secret_resolver(settings: Settings) -> SecretResolver:
    if settings.secrets_provider == "aws":
        return AwsSecretsManagerResolver(settings.aws_region)
    return EnvSecretResolver()


# ---------- outbound fetch ----------

class HttpJsonFetcher:
    """Reads one page from a connector endpoint. Every request passes the egress check first."""

    def __init__(
        self,
        settings: Settings,
        secrets: SecretResolver,
        transport: httpx.BaseTransport | None = None,
        resolver: Resolver = system_resolver,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._settings = settings
        self._secrets = secrets
        self._transport = transport
        self.resolver = resolver
        self._sleep = sleep

    def get_page(self, config: dict[str, Any], cursor: str | None) -> dict[str, Any]:
        url = f"{config['base_url'].rstrip('/')}{config['path']}"
        check_destination(url, self._settings, self.resolver)
        headers = {"Accept": "application/json"}
        if config.get("secret_ref"):
            token = self._secrets.resolve(config["secret_ref"])
            if not token:
                raise ConnectorError(422, "SECRET_NOT_FOUND", "Credential reference could not be resolved")
            headers["Authorization"] = f"Bearer {token}"
        params = {"limit": str(self._settings.page_limit)}
        if cursor:
            params["cursor"] = cursor
        return self._request(url, params, headers)

    def _request(self, url: str, params: dict[str, str], headers: dict[str, str]) -> dict[str, Any]:
        attempts = self._settings.max_retries + 1
        error: ConnectorError | None = None
        for attempt in range(attempts):
            try:
                with httpx.Client(
                    timeout=self._settings.request_timeout_seconds,
                    follow_redirects=False,
                    transport=self._transport,
                ) as client:
                    response = client.get(url, params=params, headers=headers)
            except httpx.HTTPError:
                error = ConnectorError(502, "NETWORK_ERROR", "Upstream request failed")
            else:
                if response.status_code == 200:
                    return _parse_page(response)
                error = ConnectorError(502, "UPSTREAM_ERROR", f"Upstream returned HTTP {response.status_code}")
                if response.status_code < 500:
                    raise error  # client errors and redirects are not retried
            log.warning("upstream attempt failed", extra={"attempt": attempt + 1, "code": error.code})
            if attempt + 1 < attempts:
                self._sleep(self._settings.retry_backoff_seconds * (attempt + 1))
        assert error is not None
        raise error


def _parse_page(response: httpx.Response) -> dict[str, Any]:
    try:
        payload = response.json()
    except ValueError as exc:
        raise ConnectorError(502, "UPSTREAM_ERROR", "Upstream response is not JSON") from exc
    items = payload.get("items") if isinstance(payload, dict) else None
    nxt = payload.get("next_cursor") if isinstance(payload, dict) else None
    if not isinstance(items, list) or not all(isinstance(i, dict) and "id" in i for i in items):
        raise ConnectorError(502, "UPSTREAM_ERROR", "Upstream page must be {items: [{id, ...}]}")
    if nxt is not None and not isinstance(nxt, str):
        raise ConnectorError(502, "UPSTREAM_ERROR", "next_cursor must be a string or null")
    return {"items": items, "next_cursor": nxt}


# ---------- ingestion pipeline stand-in: mask, hash, upsert ----------

_CARD = re.compile(r"\b(?:\d[ -]?){13,19}\b")
_PHONE = re.compile(r"(?<!\d)(?:\+?\d{1,2}[ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]?\d{4}(?!\d)")
_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def mask_text(text: str) -> str:
    """Mask card-like numbers, phone numbers and emails before storage."""
    text = _CARD.sub("[CARD]", text)
    text = _PHONE.sub("[PHONE]", text)
    return _EMAIL.sub("[EMAIL]", text)


def ingest_items(store: Store, connector: dict[str, Any], items: list[dict[str, Any]], ingested_at: str) -> dict[str, int]:
    """Write synced items as documents. The document id is derived from (connector, item id),
    so a page written twice updates the same record instead of adding a duplicate."""
    counts = {"created": 0, "updated": 0, "unchanged": 0}
    for item in items:
        item_id = str(item["id"])
        doc_id = f"{connector['id']}:{item_id}"
        title = mask_text(str(item.get("title", "")))
        body = mask_text(str(item.get("body", "")))
        content_hash = hashlib.sha256(f"{title}\n{body}".encode()).hexdigest()
        existing = store.get(KIND_DOCUMENT, doc_id)
        if existing is not None and existing.get("content_hash") == content_hash:
            counts["unchanged"] += 1
            continue
        store.put(KIND_DOCUMENT, {
            "id": doc_id,
            "account_id": connector["account_id"],
            "connector_id": connector["id"],
            "source": connector["name"],
            "source_uri": f"connector://{connector['name']}/{item_id}",
            "source_item_id": item_id,
            "title": title,
            "body": body,
            "content_hash": content_hash,
            "source_updated_at": item.get("updated_at"),
            "ingested_at": ingested_at,
        })
        counts["updated" if existing is not None else "created"] += 1
    return counts


# ---------- connector management ----------

_NAME = re.compile(r"^[a-z0-9][a-z0-9-]{0,79}$")
_SECRET_REF = re.compile(r"^[A-Za-z0-9_./:+=@-]{1,200}$")


class Connectors:
    def __init__(self, store: Store, settings: Settings, fetcher: HttpJsonFetcher) -> None:
        self._store = store
        self._settings = settings
        self._fetcher = fetcher

    def _owned(self, account_id: str) -> list[dict[str, Any]]:
        return [r for r in self._store.list(KIND_CONNECTOR) if r["account_id"] == account_id]

    def create(self, account_id: str, name: str, base_url: str, path: str = "/", secret_ref: str | None = None) -> dict[str, Any]:
        if not _NAME.match(name):
            raise ConnectorError(422, "VALIDATION_ERROR", "name must be lowercase letters, digits and hyphens")
        if not path.startswith("/") or "?" in path or "#" in path:
            raise ConnectorError(422, "VALIDATION_ERROR", "path must start with / and carry no query string")
        if secret_ref is not None and not _SECRET_REF.match(secret_ref):
            raise ConnectorError(422, "VALIDATION_ERROR", "secret_ref must be a reference name, not a credential value")
        check_destination(f"{base_url.rstrip('/')}{path}", self._settings, self._fetcher.resolver)
        owned = self._owned(account_id)
        if any(r["name"] == name for r in owned):
            raise ConnectorError(409, "CONFLICT", f"A connector named '{name}' already exists")
        if len(owned) >= MAX_CONNECTORS_PER_ACCOUNT:
            raise ConnectorError(429, "QUOTA_EXCEEDED", "Connector quota reached for this account")
        stamp = now_iso()
        return self._store.put(KIND_CONNECTOR, {
            "id": str(uuid.uuid4()),
            "account_id": account_id,
            "name": name,
            "kind": CONNECTOR_KIND,
            "status": "configured",
            "config": {"base_url": base_url.rstrip("/"), "path": path, "secret_ref": secret_ref},
            "cursor": None,
            "sync_state": "idle",
            "last_health": None,
            "last_sync": None,
            "created_at": stamp,
            "updated_at": stamp,
        })

    def list(self, account_id: str) -> list[dict[str, Any]]:
        return sorted(self._owned(account_id), key=lambda r: r["name"])

    def get(self, account_id: str, connector_id: str) -> dict[str, Any]:
        record = self._store.get(KIND_CONNECTOR, connector_id)
        if record is None or record["account_id"] != account_id:
            raise ConnectorError(404, "NOT_FOUND", "Connector not found")
        return record

    def record_progress(self, connector_id: str, **fields: Any) -> dict[str, Any]:
        record = self._store.get(KIND_CONNECTOR, connector_id)
        if record is None:
            raise ConnectorError(404, "NOT_FOUND", "Connector not found")
        record.update(fields)
        record["updated_at"] = now_iso()
        return self._store.put(KIND_CONNECTOR, record)

    def test(self, account_id: str, connector_id: str) -> dict[str, Any]:
        connector = self.get(account_id, connector_id)
        try:
            page = self._fetcher.get_page(connector["config"], None)
            health = {"ok": True, "checked_at": now_iso(), "message": f"{len(page['items'])} items reachable"}
        except ConnectorError as exc:
            health = {"ok": False, "checked_at": now_iso(), "message": exc.code}
        status = connector["status"]
        if not health["ok"] and status == "enabled":
            status = "error"
        elif health["ok"] and status == "error":
            status = "configured"
        log.info("connection test", extra={"connector_id": connector_id, "ok": health["ok"], "code": health["message"]})
        return self.record_progress(connector_id, last_health=health, status=status)

    def set_enabled(self, account_id: str, connector_id: str, enabled: bool) -> dict[str, Any]:
        connector = self.get(account_id, connector_id)
        if enabled and not (connector["last_health"] and connector["last_health"]["ok"]):
            raise ConnectorError(409, "CONFLICT", "Run a successful connection test before enabling")
        return self.record_progress(connector_id, status="enabled" if enabled else "disabled")

    def documents(self, account_id: str, connector_id: str | None = None) -> list[dict[str, Any]]:
        docs = [d for d in self._store.list(KIND_DOCUMENT) if d["account_id"] == account_id]
        if connector_id is not None:
            docs = [d for d in docs if d["connector_id"] == connector_id]
        return sorted(docs, key=lambda d: d["id"])
