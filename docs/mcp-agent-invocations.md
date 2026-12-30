# MCP invocations

`app/mcp_server.py` exposes the same functions that the REST routes call. Run it over stdio with `python -m app.mcp_server`. Every tool takes `account_id` from the host, so the model cannot choose another account.

```mermaid
sequenceDiagram
  participant Host as MCP host (verified account)
  participant MCP as app/mcp_server.py FastMCP
  participant T as app/tools.py and app/agent.py

  Host->>MCP: tools/call connector.create {account_id, name, base_url, path, secret_ref}
  MCP->>T: Connectors.create
  T-->>MCP: connector record (or error text with EGRESS_DENIED / CONFLICT)
  MCP-->>Host: result

  Host->>MCP: tools/call connector.test {account_id, connector_id}
  MCP->>T: Connectors.test
  T-->>MCP: record with last_health
  Host->>MCP: tools/call connector.enable {account_id, connector_id}
  MCP->>T: Connectors.set_enabled
  Host->>MCP: tools/call connector.sync {account_id, connector_id}
  MCP->>T: SyncAgent.run
  T-->>MCP: completed or failed summary
```

| Tool | Calls |
|---|---|
| `connector.create` | `Connectors.create` |
| `connector.list` | `Connectors.list` |
| `connector.test` | `Connectors.test` |
| `connector.enable` | `Connectors.set_enabled(True)` |
| `connector.sync` | `SyncAgent.run` |
| `document.list` | `Connectors.documents` |
