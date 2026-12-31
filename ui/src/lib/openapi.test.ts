import { describe, expect, it } from 'vitest';
import type { OpenApiDocument } from '../api/types';
import openapi from '../test/fixtures/openapi.json';
import { filterOperations, flattenOperations, groupByTag } from './openapi';

const doc = openapi as unknown as OpenApiDocument;

describe('openapi helpers', () => {
  it('flattens every path and method of the real app document', () => {
    const ops = flattenOperations(doc);
    const expected = Object.entries(doc.paths).reduce((n, [, m]) => n + Object.keys(m).length, 0);
    expect(ops).toHaveLength(expected);
    expect(ops).toHaveLength(11);
  });

  it('names request and response models from $ref', () => {
    const create = flattenOperations(doc).find((o) => o.method === 'POST' && o.path === '/v1/connectors');
    expect(create?.request).toBe('ConnectorIn');
    expect(create?.response).toBe('ConnectorOut');
  });

  it('groups by first tag and keeps every operation', () => {
    const groups = groupByTag(flattenOperations(doc));
    const total = groups.reduce((n, [, items]) => n + items.length, 0);
    expect(total).toBe(11);
    expect(groups.map(([tag]) => tag)).toEqual(expect.arrayContaining(['health', 'connectors', 'sync', 'documents', 'demo-upstream']));
  });

  it('filters case-insensitively by path, summary or tag', () => {
    const ops = flattenOperations(doc);
    expect(filterOperations(ops, '').length).toBe(11);
    expect(filterOperations(ops, '/SYNC').map((o) => o.path)).toEqual(['/v1/connectors/{connector_id}/sync']);
    expect(filterOperations(ops, 'demo-upstream')).toHaveLength(1);
  });
});
