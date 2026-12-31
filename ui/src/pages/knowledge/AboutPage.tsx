import { ACCEPTANCE, IMPLEMENTED, NOT_EXERCISED, PROJECT, README_NOTE } from '../../content/project';
import { Card, PageHeader, StatusPill } from '../../components/ui';

export function AboutPage() {
  const met = ACCEPTANCE.filter((c) => c.status === 'Met offline').length;
  return (
    <>
      <PageHeader eyebrow="Knowledge Base" title="About this Project" subtitle={PROJECT.chapter} />

      <div className="kpi-grid">
        <div className="kpi kpi-card">
          <span className="kpi-label">Acceptance criteria met offline</span>
          <span className="kpi-value">{met} / {ACCEPTANCE.length}</span>
          <span className="kpi-hint">checked by unit tests</span>
        </div>
        <div className="kpi kpi-card">
          <span className="kpi-label">Implemented items</span>
          <span className="kpi-value">{IMPLEMENTED.length}</span>
          <span className="kpi-hint">see the list below</span>
        </div>
        <div className="kpi kpi-card">
          <span className="kpi-label">Not exercised</span>
          <span className="kpi-value">{NOT_EXERCISED.length}</span>
          <span className="kpi-hint">quoted from the README</span>
        </div>
      </div>

      <Card title="Purpose">
        <p>{PROJECT.purpose}</p>
        <p className="small muted">
          <strong>PRD:</strong> {PROJECT.prdId}. <code>{PROJECT.prdPath}</code>
        </p>
        <p className="small muted"><strong>Status:</strong> {PROJECT.status}</p>
      </Card>

      <Card title="What is implemented">
        <ul className="plain-list">
          {IMPLEMENTED.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Card>

      <Card title="What is not exercised">
        <ul className="plain-list">
          {NOT_EXERCISED.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="small muted">{README_NOTE}</p>
      </Card>

      <Card title="PRD acceptance criteria">
        <ul className="criteria-list">
          {ACCEPTANCE.map((c) => (
            <li key={c.criterion} className="criterion">
              <StatusPill status={c.status === 'Met offline' ? 'enabled' : 'disabled'} label={c.status} />
              <div>
                <strong>{c.criterion}</strong>
                <p className="small muted">{c.evidence}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
