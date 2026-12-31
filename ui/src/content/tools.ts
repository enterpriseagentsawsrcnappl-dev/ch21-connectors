export type ToolGroup = 'Backend (Python)' | 'Data and containers' | 'User interface (ui/)';

export interface ToolEntry {
  name: string;
  group: ToolGroup;
  version: string;
  role: string;
  where: string;
}

/** Versions come from pyproject.toml, ui/package.json (installed in ui/package-lock.json) and docker-compose.yml. */
export const TOOLS: ToolEntry[] = [
  { name: 'Python', group: 'Backend (Python)', version: '3.12 (>=3.12)', role: 'Runtime for the API, MCP server and tests.', where: 'pyproject.toml; Dockerfile FROM python:3.12-slim' },
  { name: 'FastAPI', group: 'Backend (Python)', version: '0.169.0', role: 'REST routes, validation, and the OpenAPI document at /openapi.json with Swagger at /docs.', where: 'app/main.py' },
  { name: 'Uvicorn', group: 'Backend (Python)', version: '0.38.0', role: 'ASGI server that runs the FastAPI app.', where: 'Dockerfile CMD uvicorn app.main:app' },
  { name: 'Pydantic', group: 'Backend (Python)', version: '2.14.4', role: 'Request and response models. ConnectorIn uses extra="forbid" so a credential field is rejected.', where: 'app/main.py' },
  { name: 'pydantic-settings', group: 'Backend (Python)', version: '2.10.1', role: 'Reads Settings from CONNECTORS_* environment variables.', where: 'app/config.py' },
  { name: 'psycopg (binary)', group: 'Backend (Python)', version: '3.3.11', role: 'PostgreSQL driver for PostgresStore.', where: 'app/store.py' },
  { name: 'MCP Python SDK (FastMCP)', group: 'Backend (Python)', version: '1.30.0', role: 'Exposes the connector tools over stdio for an MCP client.', where: 'app/mcp_server.py' },
  { name: 'boto3', group: 'Backend (Python)', version: '1.40.0', role: 'AWS Secrets Manager adapter. Written, not called by the offline tests.', where: 'app/tools.py, AwsSecretsManagerResolver' },
  { name: 'httpx', group: 'Backend (Python)', version: '0.29.0', role: 'Outbound JSON reads with timeouts and redirects off. Tests use httpx.MockTransport, so no sockets open.', where: 'app/tools.py, HttpJsonFetcher; tests/unit/fake_upstream.py' },
  { name: 'pytest / pytest-cov', group: 'Backend (Python)', version: '8.4.1 / 6.2.1', role: 'Unit tests and coverage of app/.', where: 'pyproject.toml [test] extra; pytest.ini' },
  { name: 'PostgreSQL with pgvector image', group: 'Data and containers', version: 'pgvector/pgvector:pg16', role: 'Stores connector and document records as JSONB. The pgvector image is used; this service stores no vector columns.', where: 'docker-compose.yml postgres service; app/store.py' },
  { name: 'Docker Compose', group: 'Data and containers', version: 'Compose specification (docker-compose.yml)', role: 'Starts PostgreSQL, the API and this UI together.', where: 'docker-compose.yml' },
  { name: 'Node.js', group: 'Data and containers', version: '22 (node:22-alpine)', role: 'Build and preview image for the UI.', where: 'ui/Dockerfile' },
  { name: 'React', group: 'User interface (ui/)', version: '18.3.1', role: 'Component model for every page.', where: 'ui/src' },
  { name: 'React Router', group: 'User interface (ui/)', version: '7.18.8', role: 'Left-menu routes such as /knowledge/glossary and /learn.', where: 'ui/src/App.tsx' },
  { name: 'TypeScript', group: 'User interface (ui/)', version: '5.9.3', role: 'Type checking, run by npm run typecheck.', where: 'ui/tsconfig.json' },
  { name: 'Vite', group: 'User interface (ui/)', version: '7.3.8', role: 'Build, dev server and preview. Proxies API paths to the API service.', where: 'ui/vite.config.ts' },
  { name: 'Vitest with jsdom', group: 'User interface (ui/)', version: '3.2.7 / 31.3.0', role: 'Offline UI tests with mocked fetch. No backend needed.', where: 'ui/src/**/*.test.tsx' },
  { name: 'Testing Library (React)', group: 'User interface (ui/)', version: '16.3.3', role: 'Renders pages and queries them by role and text in tests.', where: 'ui/src/**/*.test.tsx' },
];
