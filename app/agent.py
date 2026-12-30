"""Resumable sync. A plain loop, not a LangGraph graph: the PRD has no approval gate or branching
workflow, only "read a page, ingest it, save the cursor, repeat".

Invariant: the cursor saved on the connector always points at the first page NOT yet ingested.
A failure keeps the previous cursor, so the next run resumes there. Documents are upserted by a
deterministic id, so a page that is re-read after a crash between ingest and cursor save does not
create duplicates.
"""

from __future__ import annotations

import logging
from typing import Any

from app.config import Settings
from app.store import Store
from app.tools import ConnectorError, Connectors, HttpJsonFetcher, ingest_items, now_iso

log = logging.getLogger("connectors.sync")


class SyncAgent:
    def __init__(self, connectors: Connectors, store: Store, fetcher: HttpJsonFetcher, settings: Settings) -> None:
        self._connectors = connectors
        self._store = store
        self._fetcher = fetcher
        self._settings = settings

    def run(self, account_id: str, connector_id: str) -> dict[str, Any]:
        connector = self._connectors.get(account_id, connector_id)
        if connector["status"] != "enabled":
            raise ConnectorError(409, "CONFLICT", "Connector must be enabled before sync")

        cursor = connector.get("cursor")
        totals = {"created": 0, "updated": 0, "unchanged": 0}
        pages = 0
        self._connectors.record_progress(connector_id, sync_state="running")
        log.info("sync start", extra={"connector_id": connector_id, "resume": cursor is not None})

        while True:
            if pages >= self._settings.max_pages_per_run:
                return self._finish(connector_id, "paused", pages, totals, cursor)
            try:
                page = self._fetcher.get_page(connector["config"], cursor)
            except ConnectorError as exc:
                self._record_failure(connector_id, exc.code, pages, totals)
                raise ConnectorError(
                    502, exc.code,
                    f"Sync failed after {pages} page(s); resume later from the saved cursor. {exc.message}",
                ) from exc

            counts = ingest_items(self._store, connector, page["items"], now_iso())
            for key, value in counts.items():
                totals[key] += value
            pages += 1
            cursor = page["next_cursor"]
            # Cursor saved after every page: this is the resume point.
            self._connectors.record_progress(connector_id, cursor=cursor, sync_state="running")
            log.info("page ingested", extra={"connector_id": connector_id, "page": pages, "items": len(page["items"])})
            if cursor is None:
                return self._finish(connector_id, "completed", pages, totals, None)

    def _finish(self, connector_id: str, status: str, pages: int, totals: dict[str, int], cursor: str | None) -> dict[str, Any]:
        last_sync = {"at": now_iso(), "status": status, "pages": pages, "error": None, **totals}
        self._connectors.record_progress(
            connector_id,
            cursor=cursor,
            sync_state="idle" if status == "completed" else "paused",
            last_sync=last_sync,
        )
        return {"connector_id": connector_id, **last_sync}

    def _record_failure(self, connector_id: str, code: str, pages: int, totals: dict[str, int]) -> None:
        last_sync = {"at": now_iso(), "status": "failed", "pages": pages, "error": code, **totals}
        self._connectors.record_progress(connector_id, sync_state="failed", last_sync=last_sync)
        log.warning("sync failed", extra={"connector_id": connector_id, "code": code, "pages": pages})
