export interface QuizQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  /** Index into options (0 to 3). Exactly one option is correct. */
  correct: number;
  explanation: string;
}

/** Questions answerable from this project's code and README. */
export const QUIZ: QuizQuestion[] = [
  {
    id: 'q1-allowlist',
    question: 'A connector points at a host that is not in CONNECTORS_APPROVED_DESTINATIONS. What happens?',
    options: [
      'The request is sent and a warning is logged.',
      'The request is refused with the code EGRESS_DENIED before any network request is made.',
      'The request is retried three times and then sent.',
      'The request is sent only if the scheme is https.',
    ],
    correct: 1,
    explanation: 'check_destination in app/tools.py refuses hosts that are not on approved_hosts before DNS or any HTTP call. The default list is empty, so every host is refused until one is approved.',
  },
  {
    id: 'q2-enable',
    question: 'The connection test for a connector failed. What does POST /v1/connectors/{id}/enable return?',
    options: ['200 with status "enabled"', '409 CONFLICT', '422 VALIDATION_ERROR', '502 UPSTREAM_ERROR'],
    correct: 1,
    explanation: 'Connectors.set_enabled raises 409 CONFLICT unless last_health is a passing result. A failed test blocks enabling, which is acceptance criterion 2 in the PRD.',
  },
  {
    id: 'q3-cursor',
    question: 'Where is the sync resume point stored, and when is it written?',
    options: [
      'In process memory, once, at the end of a run.',
      'On the connector record as cursor, after each page is ingested.',
      'In the documents table, once for every item.',
      'In the MCP server process, when a tool call returns.',
    ],
    correct: 1,
    explanation: 'SyncAgent.run calls record_progress with the next cursor after every page. The cursor always points at the first page not yet ingested.',
  },
  {
    id: 'q4-duplicates',
    question: 'A crash happens after a page is ingested but before the cursor is saved. Why does the re-read not create duplicate documents?',
    options: [
      'Documents are deleted before every sync starts.',
      'The cursor skips every page that was already read.',
      'The document id is connector id plus item id, and ingest_items upserts by that id.',
      'The database has a unique constraint on the email address.',
    ],
    correct: 2,
    explanation: 'ingest_items builds doc_id from the connector id and the item id, and store.put is an ON CONFLICT upsert. A matching content hash marks the item as unchanged.',
  },
  {
    id: 'q5-credential',
    question: 'Where does the value of a connector credential come from at run time?',
    options: [
      'A field named api_key in the POST /v1/connectors body.',
      'The secret_ref name, resolved from CONNECTOR_SECRET_<REF> or AWS Secrets Manager at request time.',
      'The X-Account-Id header.',
      'The CONNECTORS_APPROVED_DESTINATIONS setting.',
    ],
    correct: 1,
    explanation: 'The record stores only the reference name. ConnectorIn has extra="forbid", so an api_key field is rejected with 422. The value is sent only as a Bearer header to the approved host.',
  },
  {
    id: 'q6-scope',
    question: 'For the REST routes, which input decides which account a request can see?',
    options: [
      'An account_id field in the JSON body.',
      'The X-Account-Id header, read by get_account_id.',
      'The next_cursor value in the last page.',
      'A tenant_slug query parameter.',
    ],
    correct: 1,
    explanation: 'get_account_id in app/main.py reads X-Account-Id and returns 401 when it is missing. The body never chooses the account, so connectors and documents are filtered by that value.',
  },
  {
    id: 'q7-retry',
    question: 'The upstream answers HTTP 503 for one page, then 200. Which statement matches the retry rule?',
    options: [
      'A 404 is retried, because the page may appear later.',
      'Retries cover network errors and HTTP 5xx only, and a 4xx fails at once.',
      'Every status code is retried until the page limit is reached.',
      'Retries are disabled by default and must be turned on.',
    ],
    correct: 1,
    explanation: 'HttpJsonFetcher._request retries network errors and 5xx answers up to CONNECTORS_MAX_RETRIES (default 2). Other non-200 answers raise at once. A 503 followed by a 200 succeeds inside one run.',
  },
  {
    id: 'q8-sync-shape',
    question: 'Which description of the sync is correct for this project?',
    options: [
      'A LangGraph graph with a human approval gate.',
      'A plain loop: read a page, ingest it, save the cursor, repeat, and pause after the page limit.',
      'A scheduled job run by EventBridge for every connector.',
      'A pipeline that writes every page to Amazon S3 first.',
    ],
    correct: 1,
    explanation: 'app/agent.py is a plain loop. The README explains why: the PRD has no branching workflow or approval gate inside a sync. EventBridge scheduling is listed under "Not exercised" because it is not built.',
  },
  {
    id: 'q9-masking',
    question: 'A synced item body contains an email address. What is stored?',
    options: ['The email address unchanged.', 'The text [EMAIL] in place of the address.', 'A SHA-256 hash of the address.', 'Nothing, because the item is skipped.'],
    correct: 1,
    explanation: 'mask_text replaces emails with [EMAIL] (and card-like and phone numbers with [CARD] and [PHONE]) before ingest_items writes the document. The content hash is computed on the masked text.',
  },
];
