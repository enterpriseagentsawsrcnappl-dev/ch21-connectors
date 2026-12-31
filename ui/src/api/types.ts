/** Shapes returned by the connector API (see app/main.py). Kept in step with the Pydantic models there. */

export interface ConnectorHealth {
  ok: boolean;
  checked_at: string;
  message: string;
}

export interface SyncSummary {
  at: string;
  status: string;
  pages: number;
  error: string | null;
  created?: number;
  updated?: number;
  unchanged?: number;
}

export interface Connector {
  id: string;
  name: string;
  kind: string;
  status: 'configured' | 'enabled' | 'disabled' | 'error' | string;
  sync_state: string;
  base_url: string;
  path: string;
  secret_ref: string | null;
  cursor: string | null;
  last_health: ConnectorHealth | null;
  last_sync: SyncSummary | null;
  created_at: string;
  updated_at: string;
}

export interface SyncResult {
  connector_id: string;
  status: 'completed' | 'paused' | string;
  pages: number;
  created: number;
  updated: number;
  unchanged: number;
  error: string | null;
  at: string;
}

export interface Document {
  id: string;
  connector_id: string;
  source: string;
  source_uri: string;
  source_item_id: string;
  title: string;
  body: string;
  source_updated_at: string | null;
  ingested_at: string;
}

export interface ReadyStatus {
  status: string;
  store: 'postgres' | 'memory' | string;
  secrets_provider: string;
}

export interface OpenApiSchema {
  $ref?: string;
  type?: string;
  items?: OpenApiSchema;
}

export interface OpenApiMediaType {
  schema?: OpenApiSchema;
}

export interface OpenApiOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  requestBody?: { content?: Record<string, OpenApiMediaType> };
  responses?: Record<string, { description?: string; content?: Record<string, OpenApiMediaType> }>;
}

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description?: string };
  paths: Record<string, Partial<Record<'get' | 'post' | 'put' | 'patch' | 'delete', OpenApiOperation>>>;
}

/** Error body used by every route: {"code", "message"}. */
export interface ErrorBody {
  code: string;
  message: string;
}
