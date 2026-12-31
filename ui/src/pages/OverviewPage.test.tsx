import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../test/fetchMock';
import { renderAt } from '../test/render';
import { connectorFixture, documentFixture } from '../test/fixtures/connector';
import type { Connector, Document } from '../api/types';
import { OverviewPage, stepStates } from './OverviewPage';

const READY = { status: 'ok', store: 'postgres', secrets_provider: 'env' };

describe('overview page', () => {
  it('shows status cards and the animated diagram from the real routes', async () => {
    mockFetch({
      'GET /health/ready': () => ({ body: READY }),
      'GET /v1/connectors': () => ({ body: [] }),
      'GET /v1/documents': () => ({ body: [] }),
    });
    renderAt(<OverviewPage />);

    expect(await screen.findByRole('img', { name: /Diagram: a caller reaches REST or MCP/ })).toBeTruthy();
    expect(screen.getByText('Connectors in this account')).toBeTruthy();
    expect(screen.getByText('postgres')).toBeTruthy();
    expect(screen.getByText('No connectors yet. Run the demo flow to create demo-feed.')).toBeTruthy();
  });

  it("runs the demo flow in order through the public API with the account header", async () => {
    let connectors: Connector[] = [];
    let docs: Document[] = [];
    let current = connectorFixture({ id: "con-1" });
    const { calls } = mockFetch({
      "GET /health/ready": () => ({ body: READY }),
      "GET /v1/connectors": () => ({ body: connectors }),
      "GET /v1/documents": () => ({ body: docs }),
      "POST /v1/connectors": () => {
        connectors = [current];
        return { status: 201, body: current };
      },
      "POST /v1/connectors/con-1/test": () => {
        current = { ...current, last_health: { ok: true, checked_at: "now", message: "2 items reachable" } };
        return { body: current };
      },
      "POST /v1/connectors/con-1/enable": () => {
        current = { ...current, status: "enabled" };
        return { body: current };
      },
      "POST /v1/connectors/con-1/sync": () => {
        current = { ...current, last_sync: { at: "now", status: "completed", pages: 3, error: null } };
        docs = [documentFixture];
        return { body: { connector_id: "con-1", status: "completed", pages: 3, created: 12, updated: 0, unchanged: 0, error: null, at: "now" } };
      },
    });
    renderAt(<OverviewPage />);
    await screen.findByText("No connectors yet. Run the demo flow to create demo-feed.");
    fireEvent.click(screen.getByRole("button", { name: "Run demo flow" }));

    await waitFor(() => expect(screen.getByText(/Sync completed: 3 page\(s\), 12 created/)).toBeTruthy());

    const order = calls.map((c) => `${c.method} ${c.path.split("?")[0]}`);
    const start = order.indexOf("POST /v1/connectors");
    expect(order.slice(start, start + 5)).toEqual([
      "POST /v1/connectors",
      "POST /v1/connectors/con-1/test",
      "POST /v1/connectors/con-1/enable",
      "POST /v1/connectors/con-1/sync",
      "GET /v1/documents",
    ]);
    const createCall = calls.find((c) => c.method === "POST" && c.path === "/v1/connectors");
    expect(createCall?.account).toBe("acct-demo-001");
    expect(createCall?.body).toEqual({ name: "demo-feed", base_url: "http://api:8000", path: "/demo/feed/items" });
  });

  it('stops after a failed connection test and does not enable', async () => {
    const connector = connectorFixture({ id: 'con-9', name: 'demo-feed' });
    const { calls } = mockFetch({
      'GET /health/ready': () => ({ body: READY }),
      'GET /v1/connectors': () => ({ body: [connector] }),
      'GET /v1/documents': () => ({ body: [] }),
      'POST /v1/connectors/con-9/test': () => ({
        body: { ...connector, last_health: { ok: false, checked_at: 'now', message: 'NETWORK_ERROR' } },
      }),
    });
    renderAt(<OverviewPage />);
    await screen.findByText('Run demo flow');
    fireEvent.click(screen.getByRole('button', { name: 'Run demo flow' }));
    await waitFor(() => expect(screen.getByText('Connection test failed: NETWORK_ERROR.')).toBeTruthy());
    expect(calls.some((c) => c.path.endsWith('/enable'))).toBe(false);
  });

  it('reports an API error from a flow step in the alert banner', async () => {
    mockFetch({
      'GET /health/ready': () => ({ body: READY }),
      'GET /v1/connectors': () => ({ body: [connectorFixture({ id: 'con-2' })] }),
      'GET /v1/documents': () => ({ body: [] }),
      'POST /v1/connectors/con-2/test': () => ({ status: 404, body: { code: 'NOT_FOUND', message: 'Connector not found' } }),
    });
    renderAt(<OverviewPage />);
    await screen.findByText('Run demo flow');
    fireEvent.click(screen.getByRole('button', { name: 'Run demo flow' }));
    expect(await screen.findByText('NOT_FOUND: Connector not found')).toBeTruthy();
  });
});

describe('stepStates', () => {
  it('marks each step done only when the data shows it', () => {
    expect(stepStates([], [])).toEqual([false, false, false, false, false]);
    const enabled = connectorFixture({
      status: 'enabled',
      last_health: { ok: true, checked_at: 'now', message: 'ok' },
      last_sync: { at: 'now', status: 'completed', pages: 3, error: null },
    });
    expect(stepStates([enabled], [documentFixture])).toEqual([true, true, true, true, true]);
    expect(stepStates([connectorFixture({ status: 'enabled' })], [])).toEqual([true, false, true, false, false]);
  });
});
