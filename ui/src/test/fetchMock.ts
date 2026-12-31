import { vi } from 'vitest';

export interface RecordedCall {
  method: string;
  path: string;
  account: string | null;
  body: unknown;
}

export interface MockReply {
  status?: number;
  body?: unknown;
}

const unmatched: RecordedCall[] = [];

/** Requests that no test mocked. setup.ts fails the test when this list is not empty. */
export function takeUnmatched(): RecordedCall[] {
  return unmatched.splice(0, unmatched.length);
}

/**
 * Stubs global fetch. Routes are keyed "METHOD /path" (query string ignored).
 * Every call is recorded so tests can check the order and the account header.
 */
export function mockFetch(routes: Record<string, (call: RecordedCall) => MockReply>) {
  const calls: RecordedCall[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const call: RecordedCall = {
      method,
      path: url.pathname + url.search,
      account: headers['X-Account-Id'] ?? null,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const handler = routes[`${method} ${url.pathname}`];
    if (!handler) {
      unmatched.push(call);
      return new Response(JSON.stringify({ code: 'NOT_MOCKED', message: 'not mocked' }), { status: 404 });
    }
    const reply = handler(call);
    const status = reply.status ?? 200;
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return { calls, fn };
}

/** Shared fixtures: synthetic values only. */
export const OPENAPI_PATH = '/openapi.json';
