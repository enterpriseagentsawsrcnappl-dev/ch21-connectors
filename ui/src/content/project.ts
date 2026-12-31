export const PROJECT = {
  name: 'ch21-connectors',
  chapter: 'Chapter 21: Enterprise API and System Integration Patterns',
  prdId: 'PRD-CH21-CONNECTORS',
  prdPath: 'PRDs/PRD-CH21-CONNECTORS.md (course workspace, outside this repository)',
  purpose:
    'Connect enterprise JSON APIs to the knowledge platform safely: only allowlisted destinations, a connection test before a connector is enabled, and resumable sync.',
  status: 'Proposed in the PRD. The standalone repository implements the application layer and runs offline.',
};

/** What the code does today. Each line was checked against the file named in brackets. */
export const IMPLEMENTED: string[] = [
  'REST API with 11 operations under /v1 and /demo, each with tags, a summary and typed models [app/main.py].',
  'Connector lifecycle: create to an approved destination, connection test, enable (gated on a passing test), disable [app/tools.py].',
  'Egress check before every outbound request: scheme, approved host, resolved addresses, link-local refusal [app/tools.py check_destination].',
  'Paged sync that saves the cursor after each page, resumes after a failure and pauses after a page limit [app/agent.py].',
  'Idempotent document upsert keyed by connector id and item id, with a content hash [app/tools.py ingest_items, app/store.py].',
  'Masking of card-like numbers, phone numbers and emails before storage [app/tools.py mask_text].',
  'Bounded retries for network errors and HTTP 5xx only [app/tools.py HttpJsonFetcher].',
  'Credentials as references only; an environment resolver, and an AWS Secrets Manager adapter that is written but not called offline [app/tools.py].',
  'MCP server with six tools that call the same functions as the REST routes [app/mcp_server.py].',
  'PostgreSQL store with JSONB records for the compose stack [app/store.py, docker-compose.yml].',
  '81 offline unit tests, run from tests/unit with no network and no AWS credentials [README.md].',
  'This user interface, served by its own container on port 18021.',
];

/** Quoted from the README "Not exercised" section. Wording is kept as written. */
export const NOT_EXERCISED: string[] = [
  'AWS Secrets Manager adapter (`CONNECTORS_SECRETS_PROVIDER=aws`): written, not called.',
  'AWS EventBridge Scheduler for sync schedules: not built. The PRD names it; the sync is triggered through the API or MCP.',
  'VPC egress controls (NAT allowlist proxy or AWS Network Firewall): the application-level check is implemented; network-level enforcement is infrastructure and is not built here.',
  'PostgresStore against a live database: needs the compose stack (not run here).',
  'Live `docker compose up`: not run in this build (Docker was not running on the build machine).',
  'Observability (traces and metrics): log lines are written with ids and counts only; no tracing backend is wired.',
  'Week 3 deployment, dashboards and runbook from the PRD implementation plan.',
];

export const README_NOTE =
  'The list above is quoted from the README as written. The README also records a later compose check (its Screenshots section), so the PostgreSQL and compose items are older than the current state.';

export type CriterionStatus = 'Met offline' | 'Not done';

export interface Criterion {
  criterion: string;
  status: CriterionStatus;
  evidence: string;
}

/** PRD section 8 acceptance criteria, with the test that covers each one. */
export const ACCEPTANCE: Criterion[] = [
  {
    criterion: 'A request to a non-allowlisted host is refused in 100% of tests',
    status: 'Met offline',
    evidence: 'test_egress.py: test_non_allowlisted_host_is_refused, test_empty_allowlist_denies_everything',
  },
  {
    criterion: 'A failed connection test prevents enabling',
    status: 'Met offline',
    evidence: 'test_tools.py: test_failed_connection_test_prevents_enabling; test_api.py: test_enable_before_test_returns_409',
  },
  {
    criterion: 'A sync interrupted halfway resumes without duplicate records',
    status: 'Met offline',
    evidence: 'test_sync.py: test_interrupted_sync_resumes_without_duplicate_records, test_rerun_after_success_creates_no_duplicates',
  },
  {
    criterion: 'No credential appears in logs or stored configuration',
    status: 'Met offline',
    evidence: 'test_sync.py: test_no_credential_in_logs_or_stored_configuration; test_tools.py: test_secret_value_never_appears_in_record_or_error',
  },
  {
    criterion: 'Run the acceptance tests in the AWS account (PRD plan, week 3)',
    status: 'Not done',
    evidence: 'No AWS deployment, dashboards or runbook exist in this repository.',
  },
];
