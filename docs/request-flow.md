# Request flow: connector create, test, enable and sync

This sequence follows one connector from creation to a resumed sync. The order is fixed: create, test, enable, sync. A failed test blocks enabling. A failed page keeps the cursor where it was.

```mermaid
sequenceDiagram
  participant Op as Integration engineer
  participant API as app/main.py
  participant C as app/tools.py Connectors
  participant E as check_destination
  participant F as HttpJsonFetcher
  participant Up as Approved JSON endpoint
  participant SA as app/agent.py SyncAgent
  participant S as app/store.py Store

  Op->>API: POST /v1/connectors (name, base_url, path, secret_ref)
  API->>C: create(account, ...)
  C->>E: check scheme, approved host, resolved addresses
  E-->>C: allowed (or EGRESS_DENIED, 422, nothing stored)
  C->>S: put connector (status configured, cursor null)
  API-->>Op: 201 ConnectorOut

  Op->>API: POST /v1/connectors/{id}/test
  API->>C: test(account, id)
  C->>F: get_page(config, cursor=null)
  F->>E: check again before every request
  F->>Up: GET path?limit=N with Bearer token from secrets
  Up-->>F: 200 {items, next_cursor}
  C->>S: last_health ok=true

  Op->>API: POST /v1/connectors/{id}/enable
  API->>C: set_enabled(account, id, true)
  C-->>API: 409 if last_health is missing or failed

  Op->>API: POST /v1/connectors/{id}/sync
  API->>SA: run(account, id)
  loop each page until next_cursor is null
    SA->>F: get_page(config, cursor)
    F->>Up: GET path?cursor=...
    Up-->>F: 200 page
    SA->>S: ingest items (masked, hashed, upserted by connector:item)
    SA->>S: save cursor = next_cursor (resume point)
  end
  SA-->>API: completed (created, updated, unchanged counts)
```

## Failure path

If a page read fails after its retries, the sync stops. The cursor stays at the first page not yet ingested, `sync_state` becomes `failed`, and the API returns 502 with the error code. The next `POST .../sync` starts at that cursor. Documents already written are upserted by their deterministic ids, so re-reading a page cannot create a duplicate.
