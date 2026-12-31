import { describe, expect, it } from 'vitest';
import { ApiError, api, DEMO_ACCOUNT_ID, formatApiError } from './client';
import { mockFetch } from '../test/fetchMock';

describe('api client', () => {
  it('sends the demo account header on account-scoped calls', async () => {
    const { calls } = mockFetch({ 'GET /v1/connectors': () => ({ body: [] }) });
    await api('/v1/connectors');
    expect(calls[0].account).toBe(DEMO_ACCOUNT_ID);
  });

  it('does not send the account header on public calls', async () => {
    const { calls } = mockFetch({ 'GET /health/ready': () => ({ body: { status: 'ok' } }) });
    await api('/health/ready', { account: false });
    expect(calls[0].account).toBeNull();
  });

  it('sends a JSON body with its content type on POST', async () => {
    const { calls, fn } = mockFetch({ 'POST /v1/connectors': () => ({ status: 201, body: { id: 'x' } }) });
    const out = await api<{ id: string }>('/v1/connectors', { method: 'POST', body: { name: 'a' } });
    expect(out.id).toBe('x');
    expect(calls[0].body).toEqual({ name: 'a' });
    const init = fn.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('throws an ApiError carrying the envelope code and message', async () => {
    mockFetch({ 'POST /v1/connectors/c/sync': () => ({ status: 409, body: { code: 'CONFLICT', message: 'Connector must be enabled before sync' } }) });
    const err = await api('/v1/connectors/c/sync', { method: 'POST' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(409);
    expect(formatApiError(err)).toBe('CONFLICT: Connector must be enabled before sync');
  });

  it('falls back to the HTTP status when the body is not an envelope', async () => {
    mockFetch({ 'GET /v1/documents': () => ({ status: 502 }) });
    const err = await api('/v1/documents').catch((e: unknown) => e);
    expect((err as ApiError).code).toBe('HTTP_502');
  });

  it('formats unknown thrown values', () => {
    expect(formatApiError(new Error('plain'))).toBe('plain');
    expect(formatApiError('text')).toBe('Unexpected error');
  });
});
