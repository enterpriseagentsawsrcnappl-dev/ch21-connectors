import { useMemo, useState } from 'react';
import { api } from '../api/client';
import type { OpenApiDocument } from '../api/types';
import { Card, ErrorBanner, PageHeader, Spinner } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { filterOperations, flattenOperations, groupByTag } from '../lib/openapi';

export function ApiReferencePage() {
  const doc = useLoad(() => api<OpenApiDocument>('/openapi.json', { account: false }), 'openapi');
  const [query, setQuery] = useState('');

  const ops = useMemo(() => (doc.data ? flattenOperations(doc.data) : []), [doc.data]);
  const groups = useMemo(() => groupByTag(filterOperations(ops, query)), [ops, query]);
  const pathCount = doc.data ? Object.keys(doc.data.paths).length : 0;

  return (
    <>
      <PageHeader
        eyebrow="Developer"
        title="API reference"
        subtitle="Every operation in the FastAPI app, read from /openapi.json. Errors use the envelope {code, message}."
        actions={
          <>
            <a className="btn btn-primary" href="/docs" target="_blank" rel="noreferrer">Open Swagger UI</a>
            <a className="btn btn-ghost" href="/openapi.json" target="_blank" rel="noreferrer">openapi.json</a>
          </>
        }
      />
      <ErrorBanner error={doc.error} onRetry={doc.reload} />
      {doc.loading && !doc.data && <Spinner label="Loading the OpenAPI document" />}

      {doc.data && (
        <>
          <div className="kpi-grid">
            <div className="kpi kpi-card">
              <span className="kpi-label">Operations</span>
              <span className="kpi-value">{ops.length}</span>
              <span className="kpi-hint">method and path pairs</span>
            </div>
            <div className="kpi kpi-card">
              <span className="kpi-label">Paths</span>
              <span className="kpi-value">{pathCount}</span>
              <span className="kpi-hint">{groups.length} tag group(s) shown</span>
            </div>
            <div className="kpi kpi-card">
              <span className="kpi-label">Version</span>
              <span className="kpi-value kpi-small">{doc.data.info.version}</span>
              <span className="kpi-hint">{doc.data.info.title}</span>
            </div>
          </div>

          <div className="search-box" style={{ marginBottom: 12 }}>
            <label htmlFor="api-search" className="sr-only">Filter operations</label>
            <input
              id="api-search"
              type="search"
              placeholder="Filter by method, path, summary or tag"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {groups.map(([tag, items]) => (
            <Card key={tag} title={tag} aside={<span className="small muted">{items.length} operation(s)</span>}>
              <ul className="op-list">
                {items.map((item) => (
                  <li key={`${item.method} ${item.path}`} className="op-item" data-testid="op">
                    <span className={`method method-${item.method.toLowerCase()}`}>{item.method}</span>
                    <div className="op-body">
                      <code className="op-path">{item.path}</code>
                      <p className="op-summary">{item.summary}</p>
                      <p className="small muted">
                        Request: {item.request ?? 'none'} · Response: {item.response ?? 'none'} · Tags: {item.tags.join(', ') || 'none'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </>
      )}
    </>
  );
}
