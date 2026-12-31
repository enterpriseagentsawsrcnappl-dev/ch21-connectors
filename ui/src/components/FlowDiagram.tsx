import { useReducedMotion } from '../hooks/useReducedMotion';

interface Node {
  id: string;
  x: number;
  y: number;
  title: string;
  detail: string;
  tone: 'accent' | 'good' | 'bad' | 'info';
}

const NODES: Node[] = [
  { id: 'caller', x: 20, y: 120, title: 'Caller', detail: 'X-Account-Id header', tone: 'info' },
  { id: 'rest', x: 255, y: 30, title: 'REST /v1', detail: 'FastAPI routes', tone: 'accent' },
  { id: 'mcp', x: 255, y: 210, title: 'MCP tools', detail: 'FastMCP, six tools', tone: 'accent' },
  { id: 'tools', x: 490, y: 120, title: 'Egress check', detail: 'allowlist, then addresses', tone: 'good' },
  { id: 'api', x: 725, y: 30, title: 'Approved host', detail: 'the only outbound target', tone: 'good' },
  { id: 'store', x: 725, y: 210, title: 'PostgreSQL', detail: 'records as JSONB', tone: 'info' },
  { id: 'deny', x: 490, y: 240, title: 'EGRESS_DENIED', detail: 'refused, no request sent', tone: 'bad' },
];

const W = 190;
const H = 62;

/** Each path runs from the centre of one node to the centre of the next. */
const PATHS: { id: string; d: string; denied?: boolean }[] = [
  { id: 'c-rest', d: 'M 210 151 C 232 151, 232 61, 255 61' },
  { id: 'c-mcp', d: 'M 210 151 C 232 151, 232 241, 255 241' },
  { id: 'rest-t', d: 'M 445 61 C 468 61, 468 151, 490 151' },
  { id: 'mcp-t', d: 'M 445 241 C 468 241, 468 151, 490 151' },
  { id: 't-api', d: 'M 680 151 C 702 151, 702 61, 725 61' },
  { id: 't-store', d: 'M 680 151 C 702 151, 702 241, 725 241' },
  { id: 't-deny', d: 'M 585 182 L 585 240', denied: true },
];

const DOTS = ['c-rest', 'rest-t', 't-api', 'c-mcp', 'mcp-t', 't-store'];

const TONE: Record<Node['tone'], string> = {
  accent: 'var(--accent)',
  good: 'var(--good)',
  bad: 'var(--bad)',
  info: 'var(--info)',
};

/** Animated architecture diagram. Dots travel along the paths unless reduced motion is requested. */
export function FlowDiagram() {
  const reduced = useReducedMotion();
  return (
    <figure className="flow-figure" aria-labelledby="flow-title">
      <figcaption id="flow-title" className="small muted">
        Request path: caller, REST or MCP, egress check, then the approved host or the store
      </figcaption>
      <svg
        className="flow-svg"
        viewBox="0 0 950 310"
        role="img"
        aria-label="Diagram: a caller reaches REST or MCP, the egress check allows only approved hosts, and records go to PostgreSQL. Denied requests stop at the check."
      >
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--text-muted)" />
          </marker>
        </defs>
        {PATHS.map((p) => (
          <path
            key={p.id}
            id={p.id}
            d={p.d}
            className={p.denied ? 'flow-path flow-path-denied' : 'flow-path'}
            markerEnd="url(#arrow)"
          />
        ))}
        {!reduced &&
          DOTS.map((id, i) => {
            const path = PATHS.find((p) => p.id === id);
            return (
              <circle key={id} r="5" className="flow-dot-svg" fill="var(--accent-2)">
                <animateMotion dur="3.6s" begin={`${i * 0.6}s`} repeatCount="indefinite" path={path?.d ?? ''} />
              </circle>
            );
          })}
        {NODES.map((n) => (
          <g key={n.id} className="flow-node" transform={`translate(${n.x} ${n.y})`}>
            <rect width={W} height={H} rx="14" className="flow-node-box" stroke={TONE[n.tone]} />
            <text x="16" y="26" className="flow-node-title">{n.title}</text>
            <text x="16" y="46" className="flow-node-detail">{n.detail}</text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
