"""MCP server exposing the connector tools (Model Context Protocol, official Python SDK / FastMCP).

Run over stdio for an MCP client:  python -m app.mcp_server
The container is injected by the host. Every tool takes `account_id`, which is the verified
account the host sets; the model never chooses scope.
"""

from __future__ import annotations

from typing import Any

from mcp.server.fastmcp import FastMCP

from app.tools import Connectors

mcp = FastMCP("connectors")
_state: dict[str, Any] = {}


def bind(connectors: Connectors, sync: Any, store: Any) -> None:
    _state.update(connectors=connectors, sync=sync, store=store)


def _bound() -> dict[str, Any]:
    if not _state:
        from app.main import build_container  # imported lazily: main imports this module

        container = build_container()
        bind(container.connectors, container.sync, container.store)
    return _state


@mcp.tool(name="connector.create")
def connector_create(account_id: str, name: str, base_url: str, path: str = "/", secret_ref: str | None = None) -> dict[str, Any]:
    """Create a connector to an approved destination. secret_ref is a reference name, never a secret."""
    return _bound()["connectors"].create(account_id, name, base_url, path, secret_ref)


@mcp.tool(name="connector.list")
def connector_list(account_id: str) -> list[dict[str, Any]]:
    """Connectors owned by the verified account."""
    return _bound()["connectors"].list(account_id)


@mcp.tool(name="connector.test")
def connector_test(account_id: str, connector_id: str) -> dict[str, Any]:
    """Run the connection test. A failed test blocks enabling."""
    return _bound()["connectors"].test(account_id, connector_id)


@mcp.tool(name="connector.enable")
def connector_enable(account_id: str, connector_id: str) -> dict[str, Any]:
    """Enable a connector that passed its connection test."""
    return _bound()["connectors"].set_enabled(account_id, connector_id, True)


@mcp.tool(name="connector.sync")
def connector_sync(account_id: str, connector_id: str) -> dict[str, Any]:
    """Sync pages from the saved cursor into the knowledge documents."""
    return _bound()["sync"].run(account_id, connector_id)


@mcp.tool(name="document.list")
def document_list(account_id: str, connector_id: str | None = None) -> list[dict[str, Any]]:
    """Documents synced for the verified account, optionally for one connector."""
    return _bound()["connectors"].documents(account_id, connector_id)


if __name__ == "__main__":
    mcp.run()
