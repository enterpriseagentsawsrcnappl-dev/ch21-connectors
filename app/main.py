"""HTTP API for the connector service. Swagger UI is served at /docs, OpenAPI at /openapi.json."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app import mcp_server
from app.agent import SyncAgent
from app.config import Settings, get_settings
from app.seed import feed_page
from app.store import Store, build_store
from app.tools import (
    ConnectorError,
    Connectors,
    HttpJsonFetcher,
    Resolver,
    build_secret_resolver,
    system_resolver,
)


@dataclass
class Container:
    settings: Settings
    store: Store
    connectors: Connectors
    sync: SyncAgent


def build_container(
    settings: Settings | None = None,
    store: Store | None = None,
    transport: httpx.BaseTransport | None = None,
    resolver: Resolver = system_resolver,
    secrets: Any = None,
) -> Container:
    """Wire the services. Tests pass an in-memory store, a fake transport and a fake resolver."""
    settings = settings or get_settings()
    store = store or build_store(settings.database_url)
    fetcher = HttpJsonFetcher(settings, secrets or build_secret_resolver(settings), transport=transport, resolver=resolver)
    connectors = Connectors(store, settings, fetcher)
    return Container(settings=settings, store=store, connectors=connectors, sync=SyncAgent(connectors, store, fetcher, settings))


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    container = build_container()
    app.state.container = container
    mcp_server.bind(container.connectors, container.sync, container.store)
    yield


app = FastAPI(
    title="HTTP JSON Connectors (ch21)",
    version="0.1.0",
    description="Creates connectors only to approved destinations, tests them before enabling, "
                "and syncs pages into the knowledge documents with a resumable cursor.",
    lifespan=lifespan,
)


class ConnectorIn(BaseModel):
    model_config = ConfigDict(extra="forbid")  # no free-form fields, so no place to put a credential

    name: str = Field(min_length=1, max_length=80, description="Lowercase name, unique per account.", examples=["demo-feed"])
    base_url: str = Field(min_length=1, max_length=300, description="Scheme and host of an approved destination.",
                          examples=["http://api:8000"])
    path: str = Field(default="/", max_length=200, description="Endpoint path. No query string.", examples=["/demo/feed/items"])
    secret_ref: str | None = Field(default=None, max_length=200,
                                   description="Reference name of a credential in the secrets store. Never the value.")


class ConnectorOut(BaseModel):
    id: str
    name: str
    kind: str
    status: str = Field(description="configured, enabled, disabled or error.")
    sync_state: str
    base_url: str
    path: str
    secret_ref: str | None
    cursor: str | None = Field(description="Resume point: the first page not yet ingested.")
    last_health: dict[str, Any] | None
    last_sync: dict[str, Any] | None
    created_at: str
    updated_at: str


class SyncOut(BaseModel):
    connector_id: str
    status: str = Field(description="completed or paused (page limit reached).")
    pages: int
    created: int
    updated: int
    unchanged: int
    error: str | None
    at: str


class DocumentOut(BaseModel):
    id: str
    connector_id: str
    source: str
    source_uri: str
    source_item_id: str
    title: str
    body: str = Field(description="Masked before storage.")
    source_updated_at: str | None
    ingested_at: str


class DemoItemOut(BaseModel):
    id: str
    title: str
    body: str
    updated_at: str


class DemoPageOut(BaseModel):
    items: list[DemoItemOut]
    next_cursor: str | None


class ErrorOut(BaseModel):
    code: str
    message: str


def _connector_out(record: dict[str, Any]) -> ConnectorOut:
    config = record["config"]
    return ConnectorOut(
        id=record["id"], name=record["name"], kind=record["kind"], status=record["status"],
        sync_state=record["sync_state"], base_url=config["base_url"], path=config["path"],
        secret_ref=config.get("secret_ref"), cursor=record.get("cursor"),
        last_health=record.get("last_health"), last_sync=record.get("last_sync"),
        created_at=record["created_at"], updated_at=record["updated_at"],
    )


def get_container(request: Request) -> Container:
    return request.app.state.container


def get_account_id(request: Request) -> str:
    """The verified account comes from the X-Account-Id header set by the gateway, never from the body."""
    account_id = request.headers.get("X-Account-Id")
    if not account_id:
        raise ConnectorError(401, "UNAUTHENTICATED", "X-Account-Id header is required")
    return account_id


@app.exception_handler(ConnectorError)
async def connector_error(request: Request, exc: ConnectorError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"code": exc.code, "message": exc.message})


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    first = exc.errors()[0]
    where = ".".join(str(p) for p in first.get("loc", []) if p != "body")
    return JSONResponse(status_code=422, content={"code": "VALIDATION_ERROR", "message": f"{where}: {first.get('msg')}"})


@app.get("/health/live", tags=["health"], summary="Liveness probe")
def live() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready", tags=["health"], summary="Readiness probe")
def ready(container: Container = Depends(get_container)) -> dict[str, Any]:
    return {
        "status": "ok",
        "store": "postgres" if container.settings.database_url else "memory",
        "secrets_provider": container.settings.secrets_provider,
    }


@app.post("/v1/connectors", response_model=ConnectorOut, status_code=201, tags=["connectors"],
          summary="Create a connector to an approved destination",
          responses={401: {"model": ErrorOut}, 409: {"model": ErrorOut}, 422: {"model": ErrorOut}, 429: {"model": ErrorOut}})
def create_connector(body: ConnectorIn, account_id: str = Depends(get_account_id),
                     container: Container = Depends(get_container)) -> ConnectorOut:
    record = container.connectors.create(account_id, body.name, body.base_url, body.path, body.secret_ref)
    return _connector_out(record)


@app.get("/v1/connectors", response_model=list[ConnectorOut], tags=["connectors"],
         summary="List connectors owned by the verified account", responses={401: {"model": ErrorOut}})
def list_connectors(account_id: str = Depends(get_account_id), container: Container = Depends(get_container)) -> list[ConnectorOut]:
    return [_connector_out(r) for r in container.connectors.list(account_id)]


@app.get("/v1/connectors/{connector_id}", response_model=ConnectorOut, tags=["connectors"],
         summary="Get one connector", responses={401: {"model": ErrorOut}, 404: {"model": ErrorOut}})
def get_connector(connector_id: str, account_id: str = Depends(get_account_id),
                  container: Container = Depends(get_container)) -> ConnectorOut:
    return _connector_out(container.connectors.get(account_id, connector_id))


@app.post("/v1/connectors/{connector_id}/test", response_model=ConnectorOut, tags=["connectors"],
          summary="Run the connection test (one page read through the egress check)",
          responses={401: {"model": ErrorOut}, 404: {"model": ErrorOut}})
def test_connector(connector_id: str, account_id: str = Depends(get_account_id),
                   container: Container = Depends(get_container)) -> ConnectorOut:
    return _connector_out(container.connectors.test(account_id, connector_id))


@app.post("/v1/connectors/{connector_id}/enable", response_model=ConnectorOut, tags=["connectors"],
          summary="Enable a connector that passed its connection test",
          responses={401: {"model": ErrorOut}, 404: {"model": ErrorOut}, 409: {"model": ErrorOut}})
def enable_connector(connector_id: str, account_id: str = Depends(get_account_id),
                     container: Container = Depends(get_container)) -> ConnectorOut:
    return _connector_out(container.connectors.set_enabled(account_id, connector_id, True))


@app.post("/v1/connectors/{connector_id}/disable", response_model=ConnectorOut, tags=["connectors"],
          summary="Disable a connector", responses={401: {"model": ErrorOut}, 404: {"model": ErrorOut}})
def disable_connector(connector_id: str, account_id: str = Depends(get_account_id),
                      container: Container = Depends(get_container)) -> ConnectorOut:
    return _connector_out(container.connectors.set_enabled(account_id, connector_id, False))


@app.post("/v1/connectors/{connector_id}/sync", response_model=SyncOut, tags=["sync"],
          summary="Sync pages from the saved cursor into knowledge documents",
          responses={401: {"model": ErrorOut}, 404: {"model": ErrorOut}, 409: {"model": ErrorOut}, 502: {"model": ErrorOut}})
def sync_connector(connector_id: str, account_id: str = Depends(get_account_id),
                   container: Container = Depends(get_container)) -> SyncOut:
    return SyncOut(**container.sync.run(account_id, connector_id))


@app.get("/v1/documents", response_model=list[DocumentOut], tags=["documents"],
         summary="Documents synced for the verified account", responses={401: {"model": ErrorOut}})
def list_documents(connector_id: str | None = Query(default=None, description="Only this connector's documents."),
                   account_id: str = Depends(get_account_id), container: Container = Depends(get_container)) -> list[DocumentOut]:
    return [DocumentOut(**d) for d in container.connectors.documents(account_id, connector_id)]


@app.get("/demo/feed/items", response_model=DemoPageOut, tags=["demo-upstream"],
         summary="Synthetic paged JSON feed used by the demo connector (fake data)")
def demo_feed(cursor: str | None = Query(default=None, description="Offset cursor from the previous page."),
              limit: int = Query(default=50, ge=1, le=200)) -> DemoPageOut:
    try:
        return DemoPageOut(**feed_page(cursor, limit))
    except ValueError as exc:
        raise ConnectorError(400, "VALIDATION_ERROR", str(exc)) from exc
