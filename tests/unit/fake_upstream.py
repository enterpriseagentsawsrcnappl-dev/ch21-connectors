"""Local JSON test server, in process. It answers through httpx.MockTransport, so tests open no sockets.

Pages are offset based: the cursor is the offset of the next item, as a string. `fail_at` maps a
cursor to the number of HTTP 503 answers still to give for that page, which lets a test interrupt
a sync at a chosen page and then clear the fault to resume it.
"""

from __future__ import annotations

import json
from typing import Any

import httpx

FEED_HOST = "feed.approved.example"
TOKEN = "synthetic-test-token-not-a-secret"

ITEMS: list[dict[str, Any]] = [
    {"id": f"item-{n}", "title": f"Synthetic article {n}", "body": f"Contact tester{n}@example.test for item {n}.",
     "updated_at": f"2026-02-0{n}T10:00:00+00:00"}
    for n in range(1, 6)
]


class FakeFeed:
    def __init__(self, items: list[dict[str, Any]] | None = None, page_size: int = 2,
                 token: str | None = TOKEN, redirect_to: str | None = None) -> None:
        self.items = ITEMS if items is None else items
        self.page_size = page_size
        self.token = token
        self.redirect_to = redirect_to
        self.requests: list[dict[str, Any]] = []
        self.fail_at: dict[str, int] = {}

    def handler(self, request: httpx.Request) -> httpx.Response:
        cursor = request.url.params.get("cursor")
        self.requests.append({"host": request.url.host, "cursor": cursor,
                              "authorization": request.headers.get("authorization")})
        if self.redirect_to is not None:
            return httpx.Response(302, headers={"Location": self.redirect_to})
        if self.token is not None and request.headers.get("authorization") != f"Bearer {self.token}":
            return httpx.Response(401, json={"error": "unauthorized"})
        key = cursor or ""
        if self.fail_at.get(key, 0) > 0:
            self.fail_at[key] -= 1
            return httpx.Response(503, json={"error": "temporarily unavailable"})
        offset = int(cursor or 0)
        page = self.items[offset: offset + self.page_size]
        nxt = offset + self.page_size
        body = {"items": page, "next_cursor": str(nxt) if nxt < len(self.items) else None}
        return httpx.Response(200, content=json.dumps(body).encode(), headers={"Content-Type": "application/json"})

    def transport(self) -> httpx.MockTransport:
        return httpx.MockTransport(self.handler)
