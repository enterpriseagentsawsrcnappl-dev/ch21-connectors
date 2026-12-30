"""Synthetic demo data only. Every name, address and number here is fake.

The demo feed is served by this API at GET /demo/feed/items so the compose stack can run a
connector end to end without internet access. It is a paged JSON endpoint with the same shape
as a real upstream: {"items": [...], "next_cursor": "..."}.
"""

from __future__ import annotations

DEMO_ITEMS: list[dict[str, str]] = [
    {"id": "kb-001", "title": "Reset a locked account", "body": "Ask the customer to verify with jane.doe@example.test. Call 555-010-0101 if the email bounces.", "updated_at": "2026-01-05T09:00:00+00:00"},
    {"id": "kb-002", "title": "Refund policy", "body": "Refunds go back to the original card, for example 4111 1111 1111 1111 in test fixtures.", "updated_at": "2026-01-06T09:00:00+00:00"},
    {"id": "kb-003", "title": "Plan upgrade steps", "body": "Open the billing page and choose the new plan. Changes apply on the next invoice.", "updated_at": "2026-01-07T09:00:00+00:00"},
    {"id": "kb-004", "title": "Outage notices", "body": "Post status updates every thirty minutes. Contact the duty lead at duty.lead@example.test.", "updated_at": "2026-01-08T09:00:00+00:00"},
    {"id": "kb-005", "title": "Two-factor recovery", "body": "Recovery codes are issued once. Customers who lost them verify identity before a reset.", "updated_at": "2026-01-09T09:00:00+00:00"},
    {"id": "kb-006", "title": "Data export requests", "body": "Exports are produced within five business days. Confirm the account owner by phone at 555-010-0199.", "updated_at": "2026-01-10T09:00:00+00:00"},
    {"id": "kb-007", "title": "Invoice disputes", "body": "Disputes open a case. Attach the invoice number, never the full card number.", "updated_at": "2026-01-11T09:00:00+00:00"},
    {"id": "kb-008", "title": "API key rotation", "body": "Rotate keys in the console. Keys are shown once and must be stored in the secrets manager.", "updated_at": "2026-01-12T09:00:00+00:00"},
    {"id": "kb-009", "title": "Seat changes", "body": "Adding seats prorates the current period. Removing seats takes effect at renewal.", "updated_at": "2026-01-13T09:00:00+00:00"},
    {"id": "kb-010", "title": "Data residency", "body": "Records stay in the region chosen at onboarding. Exceptions need a signed approval.", "updated_at": "2026-01-14T09:00:00+00:00"},
    {"id": "kb-011", "title": "Escalation path", "body": "Tier two reviews cases older than two days. Managers receive a weekly digest.", "updated_at": "2026-01-15T09:00:00+00:00"},
    {"id": "kb-012", "title": "Holiday coverage", "body": "Support runs a reduced rota on public holidays. Urgent cases page the on-call engineer.", "updated_at": "2026-01-16T09:00:00+00:00"},
]


def feed_page(cursor: str | None, limit: int) -> dict[str, object]:
    """Return one page. The cursor is the offset of the next item, as a string."""
    offset = int(cursor) if cursor else 0
    if offset < 0 or offset > len(DEMO_ITEMS):
        raise ValueError("cursor out of range")
    items = DEMO_ITEMS[offset : offset + limit]
    nxt = offset + limit
    return {"items": items, "next_cursor": str(nxt) if nxt < len(DEMO_ITEMS) else None}
