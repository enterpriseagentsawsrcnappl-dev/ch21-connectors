# Architecture: HTTP JSON connectors with an egress allowlist

Three rules shape the design. Only approved destinations are called. A connector must pass a test before it is enabled. A sync saves its cursor after every page, so an interrupted run resumes without duplicates.

```mermaid
flowchart LR
  Caller["Integration engineer or gateway<br/>(X-Account-Id set by the gateway)"] --> API["app/main.py<br/>FastAPI routes"]
  Caller --> MCP["app/mcp_server.py<br/>FastMCP tools"]
  API --> TOOLS["app/tools.py<br/>Connectors, HttpJsonFetcher, ingest_items"]
  MCP --> TOOLS
  API --> SYNC["app/agent.py<br/>SyncAgent (resumable loop)"]
  MCP --> SYNC
  SYNC --> TOOLS
  TOOLS --> EGRESS["check_destination<br/>scheme, approved host, resolved IPs"]
  EGRESS -->|allowed| REMOTE["Approved JSON endpoint<br/>(HTTP 200 pages with next_cursor)"]
  EGRESS -.->|refused: EGRESS_DENIED| X(["no request leaves the service"])
  TOOLS --> SECRETS["Secret resolver<br/>env (local) or AWS Secrets Manager (adapter)"]
  TOOLS --> STORE[("Store: records table<br/>kinds: connector, document")]
  STORE --> PG[("pgvector/pgvector:pg16<br/>PostgreSQL 16")]
  SETTINGS["Settings<br/>approved_destinations, allow_private_egress"] --> EGRESS
```

## Components

| Module | Responsibility |
|---|---|
| `app/config.py` | Settings from `CONNECTORS_*` variables: approved destinations, private egress switch, retry and page limits. |
| `app/tools.py` | Egress check, secret references, bounded-retry fetcher, masking, ingestion, connector lifecycle. The only place with side effects. |
| `app/agent.py` | The sync loop: read a page, ingest it, save the cursor, repeat. A plain loop, because the PRD has no branching workflow or approval gate. |
| `app/store.py` | `MemoryStore` for tests and `PostgresStore` (JSONB records table) for compose. |
| `app/seed.py` | Synthetic demo feed and its paging function. |
| `app/main.py` | REST routes, error envelope, Swagger at `/docs`. |
| `app/mcp_server.py` | The same tools over MCP. |

## Trust boundaries

- The account comes from the `X-Account-Id` header that the gateway sets. Connector lookups outside that account return 404.
- The destination comes from an approved host list, which security reviewers own. Deny by default.
- Credentials never enter the store or the logs. The store holds a reference name such as `feed/demo`; the value is read at call time and sent only in the `Authorization` header to the approved host.
