import { useState } from 'react';
import { CODE_FILES, REQUEST_FLOW } from '../../content/codeExplainer';
import { Card, PageHeader, TabBar } from '../../components/ui';
import { useReducedMotion } from '../../hooks/useReducedMotion';

type CodeTab = 'layout' | 'flow';

export function CodeExplainerPage() {
  const [tab, setTab] = useState<CodeTab>('layout');
  return (
    <>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Code explainer"
        subtitle="The code layout file by file, and the request flow. Excerpts are copied from the repository files."
      />
      <TabBar
        label="Code explainer views"
        tabs={[
          { id: 'layout', label: 'Code layout' },
          { id: 'flow', label: 'Request flow' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'layout' ? <CodeLayout /> : <RequestFlow />}
    </>
  );
}

function CodeLayout() {
  return (
    <div className="code-files">
      {CODE_FILES.map((f) => (
        <Card key={f.file} title={f.file}>
          <p>{f.purpose}</p>
          {f.excerpt && (
            <pre className="code-block"><code>{f.excerpt}</code></pre>
          )}
          {f.excerptNote && <p className="small muted">{f.excerptNote}</p>}
        </Card>
      ))}
    </div>
  );
}

function RequestFlow() {
  const reduced = useReducedMotion();
  return (
    <ol className="flow-steps">
      {REQUEST_FLOW.map((s, i) => (
        <li
          key={s.step}
          className={`flow-step-card ${reduced ? '' : 'flow-step-animated'}`}
          style={reduced ? undefined : { animationDelay: `${i * 120}ms` }}
        >
          <h3>{s.step}</h3>
          <code className="small">{s.call}</code>
          <p>{s.what}</p>
        </li>
      ))}
    </ol>
  );
}
