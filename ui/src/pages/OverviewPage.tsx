import { useState } from 'react';
import { api } from '../api/client';
import type { Connector, Document, ReadyStatus, SyncResult } from '../api/types';
import { Card, ErrorBanner, PageHeader, Spinner, StatusPill } from '../components/ui';
import { FlowDiagram } from '../components/FlowDiagram';
import { useLoad } from '../hooks/useLoad';
import { PROJECT } from '../content/project';

/** The demo connector reads the synthetic feed served by this same API. `api` is the compose service name. */
export const DEMO_CONNECTOR = { name: 'demo-feed', base_url: 'http://api:8000', path: '/demo/feed/items' };

export const FLOW_STEPS = ['Create', 'Test', 'Enable', 'Sync', 'Read documents'] as const;

/**
 * Runs the same steps as the README curl flow, through the public API only.
 * Each step is a real request; a failed step throws and stops the flow.
 */
export async function runDemoFlow(existing: Connector[], log: (line: string) => void): Promise<void> {
  let connector = existing.find((c) => c.name === DEMO_CONNECTOR.name);
  if (!connector) {
    connector = await api<Connector>('/v1/connectors', { method: 'POST', body: DEMO_CONNECTOR });
    log(`Created ${connector.name} (status ${connector.status}).`);
  }
  connector = await api<Connector>(`/v1/connectors/${connector.id}/test`, { method: 'POST' });
  const passed = connector.last_health?.ok === true;
  log(`Connection test ${passed ? 'passed' : 'failed'}: ${connector.last_health?.message ?? 'no result'}.`);
  if (!passed) return;

  connector = await api<Connector>(`/v1/connectors/${connector.id}/enable`, { method: 'POST' });
  log(`Enabled (status ${connector.status}).`);

  const sync = await api<SyncResult>(`/v1/connectors/${connector.id}/sync`, { method: 'POST' });
  log(`Sync ${sync.status}: ${sync.pages} page(s), ${sync.created} created, ${sync.unchanged} unchanged.`);

  const docs = await api<Document[]>(`/v1/documents?connector_id=${connector.id}`);
  log(`${docs.length} document(s) stored for ${connector.name}.`);
}

interface OverviewData {
  ready: ReadyStatus;
  connectors: Connector[];
  documents: Document[];
}

async function loadOverview(): Promise<OverviewData> {
  const [ready, connectors, documents] = await Promise.all([
    api<ReadyStatus>('/health/ready', { account: false }),
    api<Connector[]>('/v1/connectors'),
    api<Document[]>('/v1/documents'),
  ]);
  return { ready, connectors, documents };
}

/** Where the demo connector is in the create, test, enable, sync, read sequence. */
export function stepStates(connectors: Connector[], documents: Document[]): boolean[] {
  const demo = connectors.find((c) => c.name === DEMO_CONNECTOR.name);
  return [
    Boolean(demo),
    demo?.last_health?.ok === true,
    demo?.status === 'enabled',
    demo?.last_sync?.status === 'completed',
    Boolean(demo && documents.some((d) => d.connector_id === demo.id)),
  ];
}

export function OverviewPage() {
  const load = useLoad(loadOverview, 'overview');
  const [log, setLog] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<unknown>(null);

  const run = async () => {
    setRunning(true);
    setRunError(null);
    setLog([]);
    try {
      await runDemoFlow(load.data?.connectors ?? [], (line) => setLog((prev) => [...prev, line]));
    } catch (err) {
      setRunError(err);
    } finally {
      setRunning(false);
      load.reload();
    }
  };

  const connectors = load.data?.connectors ?? [];
  const documents = load.data?.documents ?? [];
  const enabled = connectors.filter((c) => c.status === 'enabled').length;
  const states = stepStates(connectors, documents);

  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="HTTP JSON Connectors"
        subtitle={PROJECT.purpose}
        actions={
          <button type="button" className="btn btn-primary" onClick={run} disabled={running || load.loading}>
            {running ? 'Running demo flow' : 'Run demo flow'}
          </button>
        }
      />
      <ErrorBanner error={load.error} onRetry={load.reload} />
      <ErrorBanner error={runError} />

      <Card title="How a request moves through the service">
        <FlowDiagram />
      </Card>

      {load.loading && !load.data ? (
        <Spinner label="Loading status" />
      ) : (
        <div className="kpi-grid" aria-label="Status cards">
          <div className="kpi kpi-card">
            <span className="kpi-label">Connectors in this account</span>
            <span className="kpi-value">{connectors.length}</span>
            <span className="kpi-hint">limit 5 per account</span>
          </div>
          <div className="kpi kpi-card">
            <span className="kpi-label">Enabled</span>
            <span className="kpi-value">{enabled}</span>
            <span className="kpi-hint">only after a passing test</span>
          </div>
          <div className="kpi kpi-card">
            <span className="kpi-label">Documents stored</span>
            <span className="kpi-value">{documents.length}</span>
            <span className="kpi-hint">masked before storage</span>
          </div>
          <div className="kpi kpi-card">
            <span className="kpi-label">Record store</span>
            <span className="kpi-value kpi-small">{load.data?.ready.store ?? '-'}</span>
            <span className="kpi-hint">secrets: {load.data?.ready.secrets_provider ?? '-'}</span>
          </div>
        </div>
      )}

      <Card title="Demo flow" aside={<span className="small muted">synthetic feed on the api service</span>}>
        <ol className="stp-list" aria-label="Demo flow progress">
          {FLOW_STEPS.map((label, i) => (
            <li key={label} className={`stp ${states[i] ? "stp-done" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
              <span className="stp-dot" aria-hidden="true">{states[i] ? '✓' : i + 1}</span>
              <span className="stp-label">{label}</span>
            </li>
          ))}
        </ol>

        <h3 className="small-heading">Connectors</h3>
        {connectors.length === 0 ? (
          <p className="muted">No connectors yet. Run the demo flow to create {DEMO_CONNECTOR.name}.</p>
        ) : (
          <ul className="connector-list">
            {connectors.map((c) => (
              <li key={c.id} className="connector-item">
                <strong>{c.name}</strong>
                <StatusPill status={c.status} />
                <span className="small muted">cursor {c.cursor ?? 'start'}</span>
                <span className="small muted">last sync {c.last_sync?.status ?? 'never'}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="run-log" aria-live="polite">
          {log.map((line, i) => (
            <p key={i} className="log-line">{line}</p>
          ))}
        </div>
      </Card>
    </>
  );
}
