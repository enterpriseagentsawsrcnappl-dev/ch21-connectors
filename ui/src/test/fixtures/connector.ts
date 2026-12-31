import type { Connector, Document } from '../../api/types';

/** A synthetic connector record in the shape GET /v1/connectors returns. */
export function connectorFixture(overrides: Partial<Connector> = {}): Connector {
  return {
    id: 'con-1',
    name: 'demo-feed',
    kind: 'http_json',
    status: 'configured',
    sync_state: 'idle',
    base_url: 'http://api:8000',
    path: '/demo/feed/items',
    secret_ref: null,
    cursor: null,
    last_health: null,
    last_sync: null,
    created_at: '2026-01-01T00:00:00+00:00',
    updated_at: '2026-01-01T00:00:00+00:00',
    ...overrides,
  };
}

export const documentFixture: Document = {
  id: 'con-1:kb-001',
  connector_id: 'con-1',
  source: 'demo-feed',
  source_uri: 'connector://demo-feed/kb-001',
  source_item_id: 'kb-001',
  title: 'Reset a locked account',
  body: 'Ask the customer to verify with [EMAIL].',
  source_updated_at: '2026-01-05T09:00:00+00:00',
  ingested_at: '2026-01-01T00:00:00+00:00',
};
