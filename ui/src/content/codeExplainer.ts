export interface CodeFile {
  file: string;
  purpose: string;
  excerpt?: string;
  excerptNote?: string;
}

/** File by file. Excerpts are copied from the real files; line breaks and indentation are kept. */
export const CODE_FILES: CodeFile[] = [
  {
    file: 'app/config.py',
    purpose: 'Settings read from CONNECTORS_* environment variables. The allowlist is a comma-separated string that becomes a set of lowercase hosts. Empty means deny all.',
    excerpt: `approved_destinations: str = ""
...
@property
def approved_hosts(self) -> frozenset[str]:
    return frozenset(h.strip().lower() for h in self.approved_destinations.split(",") if h.strip())`,
  },
  {
    file: 'app/tools.py',
    purpose: 'Every side effect: the egress check, secret lookup, outbound fetch with retries, masking and upsert, and connector management. REST and MCP both call these functions.',
    excerpt: `if host not in settings.approved_hosts:
    _deny("Destination host is not on the approved egress allowlist")
for raw in _resolve(host, resolver):`,
    excerptNote: 'check_destination: the allowlist test comes before DNS resolution and before any request.',
  },
  {
    file: 'app/tools.py (ingest)',
    purpose: 'Mask, hash and upsert each item. The document id joins the connector id and the item id, so a repeated page updates the same record.',
    excerpt: `doc_id = f"{connector['id']}:{item_id}"
...
if existing is not None and existing.get("content_hash") == content_hash:
    counts["unchanged"] += 1
    continue`,
  },
  {
    file: 'app/agent.py',
    purpose: 'The sync: a plain loop. It reads a page, ingests it, saves the cursor, and repeats until next_cursor is null or the page limit is reached. A failure keeps the previous cursor.',
    excerpt: `cursor = page["next_cursor"]
# Cursor saved after every page: this is the resume point.
self._connectors.record_progress(connector_id, cursor=cursor, sync_state="running")`,
  },
  {
    file: 'app/store.py',
    purpose: 'MemoryStore for tests and PostgresStore for compose. Both keep one record table keyed by kind and id, so put is an upsert.',
    excerpt: `"INSERT INTO records (kind, id, data) VALUES (%s, %s, %s::jsonb) "
"ON CONFLICT (kind, id) DO UPDATE SET data = EXCLUDED.data",`,
  },
  {
    file: 'app/main.py',
    purpose: 'The FastAPI app. Routes declare tags, summaries and response models. The account comes from the X-Account-Id header, never from the body.',
    excerpt: `class ConnectorIn(BaseModel):
    model_config = ConfigDict(extra="forbid")  # no free-form fields, so no place to put a credential
...
@app.post("/v1/connectors/{connector_id}/enable", response_model=ConnectorOut, tags=["connectors"], ...)`,
  },
  {
    file: 'app/mcp_server.py',
    purpose: 'Six MCP tools (FastMCP) that wrap the same functions as the REST routes. Each takes account_id, which the host sets.',
    excerpt: `@mcp.tool(name="connector.sync")
def connector_sync(account_id: str, connector_id: str) -> dict[str, Any]:
    """Sync pages from the saved cursor into the knowledge documents."""
    return _bound()["sync"].run(account_id, connector_id)`,
  },
  {
    file: 'app/seed.py',
    purpose: 'Synthetic demo feed. GET /demo/feed/items serves 12 fake knowledge items in pages, so the stack syncs without internet access. Every name and number is fake.',
    excerpt: `def feed_page(cursor: str | None, limit: int) -> dict[str, object]:
    offset = int(cursor) if cursor else 0`,
  },
  {
    file: 'tests/unit/',
    purpose: 'Offline tests: test_egress.py (allowlist and addresses), test_tools.py (lifecycle, masking, secrets, retries), test_sync.py (paging, cursor, resume), test_api.py (status codes, envelope, OpenAPI), test_mcp.py (tool list and calls). fake_upstream.py serves pages through httpx.MockTransport.',
    excerptNote: 'Run with: python -m pytest -q tests/unit --cov=app',
  },
  {
    file: 'ui/src/',
    purpose: 'This UI. content/ holds the glossary, project facts, tools and quiz; pages/ holds one page per menu item; api/client.ts is the only place that calls the API.',
  },
];

export interface FlowStep {
  step: string;
  call: string;
  what: string;
}

/** The request flow from the README, in the order the code runs it. */
export const REQUEST_FLOW: FlowStep[] = [
  { step: '1. Create', call: 'POST /v1/connectors', what: 'The body is validated (extra fields are refused). Connectors.create checks the name, path and secret reference, runs check_destination, then stores a "configured" connector.' },
  { step: '2. Test', call: 'POST /v1/connectors/{id}/test', what: 'One page is read through get_page, which runs the egress check first. The result is saved as last_health. A failure moves an enabled connector to "error".' },
  { step: '3. Enable', call: 'POST /v1/connectors/{id}/enable', what: 'Refused with 409 CONFLICT unless the last test passed. Run a successful connection test before enabling.' },
  { step: '4. Sync', call: 'POST /v1/connectors/{id}/sync', what: 'SyncAgent.run reads pages from the saved cursor, ingests each one, and saves the cursor after each page. It stops when next_cursor is null, or pauses at the page limit.' },
  { step: '5. Failure', call: 'same sync call', what: 'A failed page returns 502 with the error code. The cursor keeps the last value saved, so the next run resumes there.' },
  { step: '6. Read', call: 'GET /v1/documents', what: 'Returns the masked documents for the verified account, optionally filtered by connector_id.' },
];
