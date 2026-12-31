import type { OpenApiDocument, OpenApiOperation, OpenApiSchema } from '../api/types';

export const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

export interface FlatOperation {
  method: string;
  path: string;
  tag: string;
  tags: string[];
  summary: string;
  request: string | null;
  response: string | null;
  op: OpenApiOperation;
}

/** Name of the component a schema points to, e.g. "ConnectorOut". Falls back to the JSON type. */
export function schemaName(schema: OpenApiSchema | undefined): string | null {
  if (!schema) return null;
  if (schema.$ref) return schema.$ref.split('/').pop() ?? null;
  if (schema.type === 'array' && schema.items) return `list[${schemaName(schema.items) ?? 'any'}]`;
  return schema.type ?? null;
}

/** The success response (first 2xx) and its schema name. */
export function responseName(op: OpenApiOperation): string | null {
  const codes = Object.keys(op.responses ?? {}).filter((c) => c.startsWith('2'));
  for (const code of codes) {
    const media = op.responses?.[code]?.content?.['application/json'];
    if (media) return schemaName(media.schema);
  }
  return null;
}

export function requestName(op: OpenApiOperation): string | null {
  const media = op.requestBody?.content?.['application/json'];
  return media ? schemaName(media.schema) : null;
}

/** Flattens paths x methods into one list, in document order. */
export function flattenOperations(doc: OpenApiDocument): FlatOperation[] {
  const out: FlatOperation[] = [];
  for (const [path, methods] of Object.entries(doc.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const op = methods[method];
      if (!op) continue;
      const tags = op.tags ?? [];
      out.push({
        method: method.toUpperCase(),
        path,
        tag: tags[0] ?? 'Other',
        tags,
        summary: op.summary ?? '',
        request: requestName(op),
        response: responseName(op),
        op,
      });
    }
  }
  return out;
}

/** Groups operations by their first tag, keeping first-seen order. */
export function groupByTag(items: FlatOperation[]): [string, FlatOperation[]][] {
  const map = new Map<string, FlatOperation[]>();
  for (const item of items) map.set(item.tag, [...(map.get(item.tag) ?? []), item]);
  return [...map.entries()];
}

/** Case-insensitive search across method, path, summary, description and tags. */
export function filterOperations(items: FlatOperation[], query: string): FlatOperation[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((i) =>
    `${i.method} ${i.path} ${i.summary} ${i.op.description ?? ''} ${i.tags.join(' ')}`.toLowerCase().includes(q),
  );
}
