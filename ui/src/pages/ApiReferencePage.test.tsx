import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import openapi from '../test/fixtures/openapi.json';
import { mockFetch } from '../test/fetchMock';
import { renderAt } from '../test/render';
import { ApiReferencePage } from './ApiReferencePage';

describe('API reference page', () => {
  it('renders every operation of the API with method, path, summary and models', async () => {
    mockFetch({ 'GET /openapi.json': () => ({ body: openapi }) });
    renderAt(<ApiReferencePage />, '/api');

    await waitFor(() => expect(screen.getAllByTestId('op')).toHaveLength(11));
    const rows = screen.getAllByTestId('op');
    const text = rows.map((r) => r.textContent ?? '').join('\n');
    expect(text).toContain('/v1/connectors/{connector_id}/sync');
    expect(text).toContain('/demo/feed/items');
    expect(text).toContain('Request: ConnectorIn');
    expect(text).toContain('Response: ConnectorOut');
  });

  it('links to Swagger at /docs and to the OpenAPI document', async () => {
    mockFetch({ 'GET /openapi.json': () => ({ body: openapi }) });
    renderAt(<ApiReferencePage />, '/api');
    const swagger = await screen.findByRole('link', { name: 'Open Swagger UI' });
    expect(swagger.getAttribute('href')).toBe('/docs');
    expect(screen.getByRole('link', { name: 'openapi.json' }).getAttribute('href')).toBe('/openapi.json');
  });

  it('filters the list by the search box', async () => {
    mockFetch({ 'GET /openapi.json': () => ({ body: openapi }) });
    renderAt(<ApiReferencePage />, '/api');
    await screen.findAllByTestId('op');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '/v1/documents' } });
    const rows = screen.getAllByTestId('op');
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText('/v1/documents')).toBeTruthy();
  });

  it('shows the error envelope when the document cannot be loaded', async () => {
    mockFetch({ 'GET /openapi.json': () => ({ status: 500, body: { code: 'INTERNAL', message: 'boom' } }) });
    renderAt(<ApiReferencePage />, '/api');
    expect((await screen.findByRole('alert')).textContent).toContain('INTERNAL: boom');
  });
});
