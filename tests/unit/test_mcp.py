import asyncio

import pytest

from app import mcp_server
from tests.unit.conftest import SECRET_REF
from tests.unit.fake_upstream import FEED_HOST


@pytest.fixture
def bound(container):
    mcp_server.bind(container.connectors, container.sync, container.store)
    return container


def _tool_names() -> set[str]:
    return {t.name for t in asyncio.run(mcp_server.mcp.list_tools())}


def _call(name: str, args: dict):
    result = asyncio.run(mcp_server.mcp.call_tool(name, args))
    return str(result)


def test_mcp_server_exposes_the_connector_tools() -> None:
    assert _tool_names() == {
        "connector.create", "connector.list", "connector.test", "connector.enable",
        "connector.sync", "document.list",
    }


def test_mcp_create_and_list_use_the_bound_container(bound) -> None:
    args = {"account_id": "acct-mcp", "name": "demo-feed", "base_url": f"https://{FEED_HOST}",
            "path": "/items", "secret_ref": SECRET_REF}
    assert "demo-feed" in _call("connector.create", args)
    assert "demo-feed" in _call("connector.list", {"account_id": "acct-mcp"})
    assert "demo-feed" not in _call("connector.list", {"account_id": "acct-other"})


def test_mcp_refuses_non_allowlisted_destination(bound) -> None:
    with pytest.raises(Exception) as exc:
        asyncio.run(mcp_server.mcp.call_tool("connector.create", {
            "account_id": "acct-mcp", "name": "bad", "base_url": "https://evil.example.net", "path": "/x",
        }))
    assert "approved egress allowlist" in str(exc.value)


def test_mcp_sync_tool_runs_the_same_sync_as_rest(bound) -> None:
    created = bound.connectors.create("acct-mcp", "demo", f"https://{FEED_HOST}", "/items", SECRET_REF)
    bound.connectors.test("acct-mcp", created["id"])
    bound.connectors.set_enabled("acct-mcp", created["id"], True)
    assert "completed" in _call("connector.sync", {"account_id": "acct-mcp", "connector_id": created["id"]})
    assert "source" in _call("document.list", {"account_id": "acct-mcp"})
