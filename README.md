# ch21-connectors

**Book chapter 21: Enterprise API and System Integration Patterns.** An HTTP JSON connector service: connectors go only to approved destinations, must pass a connection test before they can be enabled, and sync page by page with a saved cursor into the knowledge documents.

**PRD:** [PRD-CH21-CONNECTORS.md](../../../PRDs/PRD-CH21-CONNECTORS.md)

Synthetic data only. The demo feed is served by this same API, so nothing here calls the internet.

## Architecture and flow

- [docs/architecture.md](docs/architecture.md): components, trust boundaries
- [docs/request-flow.md](docs/request-flow.md): create, test, enable, sync, failure path
- [docs/agentic-flow.md](docs/agentic-flow.md): why the sync is a plain loop
- [docs/mcp-agent-invocations.md](docs/mcp-agent-invocations.md): MCP tool to function mapping

```mermaid
flowchart LR
  Caller["Caller with X-Account-Id"] --> API["FastAPI /v1"]
  Caller --> MCP["FastMCP tools"]
  API --> Tools["tools.py: egress check, fetch, ingest"]
  MCP --> Tools
  Tools --> Egress{"approved host?<br/>resolved IPs public?"}
  Egress -- yes --> Up["Approved JSON endpoint"]
  Egress -- no --> Deny["422 EGRESS_DENIED"]
  Tools --> Store[("PostgreSQL 16 + pgvector image<br/>records: connector, document")]
```

## How to run

### Unit tests (no Docker, no network, no AWS credentials)

```bash
python -m venv .venv && . .venv/bin/activate
pip install -e ".[test]"
python -m pytest -q tests/unit --cov=app --cov-report=term
```

### Docker Compose stack

```bash
docker compose up --build
open http://localhost:18021      # React UI
open http://localhost:19021/docs # Swagger UI
```

The stack has three services: `postgres` (pgvector image, host port 25021), `api` (host port 19021) and `ui` (host port 18021, waits for the API health check).

Try the flow with curl. The gateway header is simulated with `X-Account-Id`:

```bash
A='X-Account-Id: acct-demo-001'
curl -s -X POST localhost:19021/v1/connectors -H "$A" -H 'Content-Type: application/json' \
  -d '{"name":"demo-feed","base_url":"http://api:8000","path":"/demo/feed/items"}'
curl -s -X POST localhost:19021/v1/connectors/<id>/test -H "$A"
curl -s -X POST localhost:19021/v1/connectors/<id>/enable -H "$A"
curl -s -X POST localhost:19021/v1/connectors/<id>/sync -H "$A"
curl -s "localhost:19021/v1/documents?connector_id=<id>" -H "$A"
```

Compose sets `CONNECTORS_APPROVED_DESTINATIONS=api` and `CONNECTORS_ALLOW_PRIVATE_EGRESS=true`. The second setting lets the API reach its own container network. It is a demo-only setting; outside compose the default is off.

## UI

A React 18 + TypeScript app in `ui/` (Vite), built on the same shell as ch30. It runs on port **18021**. The dev and preview servers proxy `/v1`, `/health`, `/demo`, `/openapi.json` and `/docs` to the API. The proxy target is `API_PROXY_TARGET`: `http://localhost:19021` by default, `http://api:8000` in compose.

Left menu, in order:

- **Overview**: the request flow as an animated SVG diagram, status cards, and a "Run demo flow" button that runs create, test, enable, sync and read through the public API.
- **API reference**: every operation from `/openapi.json` with method, path, summary, tags and request and response model names, plus a link to Swagger at `/docs`.
- **Knowledge Base**: **Term glossary**, **About this Project** (purpose, PRD, implemented items, the README "Not exercised" list, acceptance criteria) and **Tools & Frameworks** (versions from `pyproject.toml`, `ui/package.json` and compose). The **Code explainer** is a tab in the same Knowledge Base section, with the code layout file by file and the request flow.
- **Check My Understanding** (bottom of the menu): 9 multiple-choice questions with explanations, drawn from this code and README.

```bash
# with the stack running (docker compose up --build)
open http://localhost:18021

# local UI development against an API on port 19021
cd ui && npm ci && npm run dev
npm test          # 41 offline tests, fetch mocked, no backend
npm run build     # typecheck and production build
```

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `CONNECTORS_DATABASE_URL` | unset (memory store) | PostgreSQL URL for `PostgresStore` |
| `CONNECTORS_APPROVED_DESTINATIONS` | empty (deny all) | Comma-separated hostnames approved by security reviewers |
| `CONNECTORS_ALLOW_PRIVATE_EGRESS` | `false` | Allows plain http and private addresses (demo compose only) |
| `CONNECTORS_SECRETS_PROVIDER` | `env` | `env` reads `CONNECTOR_SECRET_<REF>`; `aws` reads AWS Secrets Manager |
| `CONNECTORS_PAGE_LIMIT` | `50` | Items requested per page |
| `CONNECTORS_MAX_RETRIES` | `2` | Retries for network errors and HTTP 5xx only |
| `CONNECTORS_MAX_PAGES_PER_RUN` | `100` | A run pauses after this many pages and resumes on the next call |

## Endpoints

Swagger UI is at `/docs` and the OpenAPI document at `/openapi.json`. Every route has a summary and tags. Errors use `{"code", "message"}`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health/live`, `/health/ready` | Probes |
| POST | `/v1/connectors` | Create a connector (201) |
| GET | `/v1/connectors` | List the account's connectors |
| GET | `/v1/connectors/{id}` | One connector, including cursor and last health |
| POST | `/v1/connectors/{id}/test` | Connection test (one page through the egress check) |
| POST | `/v1/connectors/{id}/enable` | Enable; 409 unless the last test passed |
| POST | `/v1/connectors/{id}/disable` | Disable |
| POST | `/v1/connectors/{id}/sync` | Sync from the saved cursor; 502 on failure |
| GET | `/v1/documents` | Synced documents, optionally `?connector_id=` |
| GET | `/demo/feed/items` | Synthetic paged JSON feed used by the demo connector |

`POST /v1/connectors` accepts only `name`, `base_url`, `path` and `secret_ref`. Any other field, including `api_key`, is rejected with 422, so a credential has no place to go.

## MCP tools

`python -m app.mcp_server` (stdio) exposes the same functions: `connector.create`, `connector.list`, `connector.test`, `connector.enable`, `connector.sync`, `document.list`. Each takes `account_id`.

## Tests

- Unit tests: **81 passed**, 0 failed.
- UI tests (`ui/`, `npm test`): **41 passed**, 0 failed, offline with fetch mocked. `npm run build` (typecheck and Vite build) passes.
- Coverage of `app/` (measured with `pytest --cov=app`): **92% total**. The PostgresStore branch (`app/store.py`) and the AWS Secrets Manager adapter (`app/tools.py`) are not exercised offline, which is why they are the lowest lines.
- The upstream is a local JSON test server (`tests/unit/fake_upstream.py`). It answers through `httpx.MockTransport`, so tests open no sockets. DNS is a fixed table, so no name is resolved.

Test files: `test_egress.py` (allowlist and address rules), `test_tools.py` (connector lifecycle, masking, secrets, retries), `test_sync.py` (paging, cursor, resume, logs), `test_api.py` (status codes, envelope, OpenAPI, full flow), `test_mcp.py` (tool list and calls).

### Acceptance criteria

| PRD criterion | Test or status |
|---|---|
| A request to a non-allowlisted host is refused in 100% of tests | `test_non_allowlisted_host_is_refused` (12 cases), `test_empty_allowlist_denies_everything`, `test_fetch_checks_egress_before_any_request`, `test_sync_refuses_destination_that_became_private` |
| A failed connection test prevents enabling | `test_failed_connection_test_prevents_enabling`, `test_enabling_without_any_test_is_refused`, `test_enable_before_test_returns_409` |
| A sync interrupted halfway resumes without duplicate records | `test_interrupted_sync_resumes_without_duplicate_records`, `test_rerun_after_success_creates_no_duplicates` |
| No credential appears in logs or stored configuration | `test_no_credential_in_logs_or_stored_configuration`, `test_secret_value_never_appears_in_record_or_error`, `test_create_rejects_a_credential_field` |
| FR1 allowlisted destination only | `test_create_connector_to_approved_destination`, `test_create_refuses_non_allowlisted_destination` |
| FR3 page by page, cursor after each page | `test_cursor_is_saved_after_each_page`, `test_sync_reads_every_page_and_completes` |
| FR5 source and time metadata | `test_records_carry_source_and_time_metadata` |
| Security: deny by default, masking | `test_mask_text_removes_email_phone_and_card_numbers`, `test_synced_bodies_are_masked_before_storage` |
| Reliability: bounded retries, failures reported | `test_fetcher_gives_up_after_bounded_retries`, `test_failed_sync_returns_502_and_keeps_the_cursor`, `test_client_error_is_not_retried` |

## Not exercised

- AWS Secrets Manager adapter (`CONNECTORS_SECRETS_PROVIDER=aws`): written, not called.
- AWS EventBridge Scheduler for sync schedules: not built. The PRD names it; the sync is triggered through the API or MCP.
- VPC egress controls (NAT allowlist proxy or AWS Network Firewall): the application-level check is implemented; network-level enforcement is infrastructure and is not built here.
- PostgresStore against a live database: needs the compose stack (not run here).
- Live `docker compose up`: not run in this build (Docker was not running on the build machine).
- Observability (traces and metrics): log lines are written with ids and counts only; no tracing backend is wired.
- Week 3 deployment, dashboards and runbook from the PRD implementation plan.

## Check My Understanding

1. **Why does `check_destination` run before every request, not only at create time?**
   Because the resolved address can change after a connector is created. The sync test `test_sync_refuses_destination_that_became_private` shows a host that was approved but now resolves to 10.0.0.9 being refused before any request leaves.

2. **What does "deny by default" mean in this service?**
   An empty `CONNECTORS_APPROVED_DESTINATIONS` allows no host at all. A host must be on the approved list, use https (unless the demo switch is on), and resolve to public addresses.

3. **Why is the connection test required before enabling?**
   A connector that cannot be read should not be turned on for sync. `set_enabled(True)` returns 409 when there is no passing health record, and a later failed test on an enabled connector moves it to `error`.

4. **Where is the resume point, and when is it saved?**
   In the connector record as `cursor`. It is written after each page has been ingested. A failure keeps the previous value, so the next run starts from the first page not yet ingested.

5. **How does a re-read page avoid duplicates after a crash between ingest and cursor save?**
   Each document's id is `connector_id:item_id`, and `ingest_items` upserts by that id. Reading the same page again finds the same records, and the content hash marks them `unchanged`.

6. **Why does the cursor not hold credentials, and where does the token live?**
   The record stores only `secret_ref`, a name. The token is resolved from the environment (`CONNECTOR_SECRET_<REF>`) or from AWS Secrets Manager at request time, sent only as a Bearer header to the approved host, and never logged or stored.

7. **Why is this sync a plain loop and not a LangGraph graph?**
   The PRD has no branching workflow and no approval gate inside a sync. The only decisions are continue, stop or fail, which a loop expresses directly. LangGraph would add a dependency without adding control.

8. **What happens when the upstream answers HTTP 404 versus HTTP 503?**
   404 (and any non-5xx other than 200) fails at once with `UPSTREAM_ERROR`, because a retry will not change the answer. 503 is retried up to `CONNECTORS_MAX_RETRIES` times with a short backoff.

## Layout notes

- `llm.py` from the conventions layout is not included. The PRD has no model call, so there is no model adapter to put there. The sync worker in `app/agent.py` is the only "agent" logic.
- `app/mcp_server.py` builds its container lazily from `app/main.py` when it is run standalone.

## Screenshots

**Compose verification (31 Dec 2026):** `docker compose up --build` started the API and PostgreSQL containers, and `GET http://localhost:19021/health/live` returned HTTP 200. Statements elsewhere in this README that say the stack was not run describe the original build pass; this check ran afterwards.

![Swagger UI](docs/screenshots/swagger.png)

Swagger UI (`/docs`), captured from the running docker compose stack.

**UI screenshots** (captured from the compose stack at http://localhost:18021 after one demo flow run):

![Overview: request flow, status cards and demo flow](docs/screenshots/overview.png)

![API reference: every operation from /openapi.json](docs/screenshots/api-reference.png)

![Knowledge Base: Term glossary](docs/screenshots/knowledge-glossary.png)

![Knowledge Base: About this Project](docs/screenshots/knowledge-about.png)

![Check My Understanding](docs/screenshots/check-my-understanding.png)
