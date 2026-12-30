# Agentic flow: why the sync is a loop, not a graph

The chapter's "agent" is the sync worker in `app/agent.py`. It has no model and makes no decisions about content. Its control flow is one loop with one exit condition, so a plain loop fits and LangGraph is not used.

```mermaid
flowchart TD
  Start(["run(account, connector)"]) --> Gate{"status == enabled?"}
  Gate -- no --> Refuse["409 CONFLICT"]
  Gate -- yes --> Resume["cursor = saved cursor (null on first run)"]
  Resume --> Fetch["get_page(config, cursor)"]
  Fetch -- ConnectorError after retries --> Fail["record failed, keep cursor, raise 502"]
  Fetch -- page --> Ingest["ingest_items: mask, hash, upsert"]
  Ingest --> Save["save cursor = next_cursor"]
  Save --> More{"next_cursor is null?"}
  More -- yes --> Done(["completed"])
  More -- no --> Limit{"pages == max_pages_per_run?"}
  Limit -- yes --> Paused(["paused: rerun resumes"])
  Limit -- no --> Fetch
```

Decision points, and what each one does when it fails:

| Decision | Outcome when it fails |
|---|---|
| Connector enabled? | 409, no request is made. |
| Destination allowed? | 422 `EGRESS_DENIED` before any socket is opened. |
| Page read succeeded? | Bounded retries for network errors and 5xx. Other 4xx responses fail at once. |
| Next cursor present? | Absent means the feed is complete; the saved cursor is cleared. |
