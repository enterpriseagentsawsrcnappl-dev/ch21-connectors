import type { ErrorBody } from './types';

/**
 * Account scope comes from the gateway header X-Account-Id (app/main.py get_account_id).
 * This value is synthetic demo data. The browser sends it because there is no login in this build.
 */
export const DEMO_ACCOUNT_ID = 'acct-demo-001';

/** Base for relative API calls. The dev and preview servers proxy these paths to the API. */
export const API_BASE = '';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** Turns any thrown value into one readable line for an error banner. */
export function formatApiError(error: unknown): string {
  if (error instanceof ApiError) return `${error.code}: ${error.message}`;
  if (error instanceof Error) return error.message;
  return 'Unexpected error';
}

export interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  account?: boolean;
}

/** One JSON request. Throws ApiError with the server's code and message when the status is not 2xx. */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, account = true } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (account) headers['X-Account-Id'] = DEMO_ACCOUNT_ID;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const payload: unknown = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const err = (payload ?? {}) as Partial<ErrorBody>;
    throw new ApiError(response.status, err.code ?? `HTTP_${response.status}`, err.message ?? response.statusText);
  }
  return payload as T;
}
