export interface GlossaryTerm {
  term: string;
  definition: string;
  where: string;
}

/** Terms from this project's domain. Each one names where it appears in the code. */
export const GLOSSARY: GlossaryTerm[] = [
  {
    term: 'Connector',
    definition: 'A saved configuration for one HTTP JSON source: base URL, path, optional secret reference, sync cursor and status.',
    where: 'app/tools.py, Connectors.create; stored as record kind "connector"; POST /v1/connectors.',
  },
  {
    term: 'Egress allowlist',
    definition: 'The list of hostnames that security reviewers approve for outbound calls. An empty list allows no host.',
    where: 'app/config.py, approved_destinations and approved_hosts; set by CONNECTORS_APPROVED_DESTINATIONS.',
  },
  {
    term: 'Deny by default',
    definition: 'A request is refused unless a rule explicitly allows it. Unknown hosts, plain http and private addresses are refused by default.',
    where: 'app/tools.py, check_destination; config default allow_private_egress = False.',
  },
  {
    term: 'Egress check',
    definition: 'The test run before every outbound request: scheme, approved host, then every resolved address.',
    where: 'app/tools.py, check_destination, called from HttpJsonFetcher.get_page before any request is sent.',
  },
  {
    term: 'Connection test',
    definition: 'One page read through the egress check. It records whether the connector is reachable and what it returned.',
    where: 'app/tools.py, Connectors.test; POST /v1/connectors/{connector_id}/test.',
  },
  {
    term: 'Enable gate',
    definition: 'The rule that a connector can be enabled only after a passing connection test. Otherwise the API returns 409.',
    where: 'app/tools.py, Connectors.set_enabled; POST /v1/connectors/{connector_id}/enable.',
  },
  {
    term: 'Sync cursor',
    definition: 'The resume point saved on the connector: the first page not yet ingested. Stored after each page.',
    where: 'app/agent.py, SyncAgent.run (record_progress with cursor=); field cursor on the connector record.',
  },
  {
    term: 'Resumable sync',
    definition: 'A sync that restarts from the saved cursor after a failure instead of from the first page.',
    where: 'app/agent.py, SyncAgent.run; tests/unit/test_sync.py, test_interrupted_sync_resumes_without_duplicate_records.',
  },
  {
    term: 'Paused run',
    definition: 'A sync that stops after CONNECTORS_MAX_PAGES_PER_RUN pages with status "paused". The next call continues from the cursor.',
    where: 'app/agent.py, SyncAgent.run and _finish; config field max_pages_per_run.',
  },
  {
    term: 'Idempotent upsert',
    definition: 'Writing the same record again updates it instead of adding a copy. Document ids are connector id plus item id.',
    where: 'app/tools.py, ingest_items (doc_id = connector id and item id); app/store.py, put (ON CONFLICT DO UPDATE).',
  },
  {
    term: 'Content hash',
    definition: 'A SHA-256 digest of the masked title and body. A document with the same hash is counted as unchanged.',
    where: 'app/tools.py, ingest_items (content_hash).',
  },
  {
    term: 'Masking',
    definition: 'Replacing card-like numbers, phone numbers and email addresses with [CARD], [PHONE] and [EMAIL] before text is stored.',
    where: 'app/tools.py, mask_text; applied in ingest_items before store.put.',
  },
  {
    term: 'Secret reference',
    definition: 'A name such as demo/feed that points to a credential. The record stores the name, never the value.',
    where: 'app/tools.py, ConnectorIn.secret_ref in app/main.py; EnvSecretResolver and AwsSecretsManagerResolver.',
  },
  {
    term: 'Bearer token',
    definition: 'A credential sent in the Authorization header. It goes only to an approved host and is never logged.',
    where: 'app/tools.py, HttpJsonFetcher.get_page (headers["Authorization"]).',
  },
  {
    term: 'Bounded retry',
    definition: 'A capped number of retries for network errors and HTTP 5xx answers. Client errors are not retried.',
    where: 'app/tools.py, HttpJsonFetcher._request; config max_retries (CONNECTORS_MAX_RETRIES).',
  },
  {
    term: 'Account scope',
    definition: 'The verified account id from the X-Account-Id gateway header. It decides which connectors and documents a caller can see.',
    where: 'app/main.py, get_account_id; Connectors._owned and Connectors.get in app/tools.py.',
  },
  {
    term: 'Error envelope',
    definition: 'The JSON error body every route returns: {"code", "message"}. Messages never include credentials.',
    where: 'app/main.py, exception handlers for ConnectorError and RequestValidationError.',
  },
  {
    term: 'Link-local address',
    definition: 'An address such as 169.254.169.254 used by cloud metadata services. The egress check refuses it in every setting.',
    where: 'app/tools.py, check_destination (ip.is_link_local).',
  },
  {
    term: 'Document',
    definition: 'A masked record built from one synced item, with source, source_uri, item id and ingestion time.',
    where: 'app/tools.py, ingest_items; record kind "document"; GET /v1/documents.',
  },
  {
    term: 'Ingestion pipeline',
    definition: 'The steps between a fetched page and the stored document: mask, hash, upsert. This build implements them locally.',
    where: 'app/tools.py, ingest_items and mask_text; the PRD names the platform pipeline this stands in for.',
  },
  {
    term: 'MCP tool',
    definition: 'A function exposed over the Model Context Protocol. The connector tools call the same functions as the REST routes.',
    where: 'app/mcp_server.py, six tools named connector.* and document.list.',
  },
];
