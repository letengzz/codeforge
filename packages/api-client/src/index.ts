import type { ApiResponse } from '@codeforge/shared-types';

export type { ApiResponse };

export const API_PREFIX = '/api/v1';

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  baseUrl?: string;
  accessToken?: string | null;
}

export async function request<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const { body, baseUrl = API_PREFIX, accessToken, headers, ...init } = options;
  const finalHeaders = new Headers(headers);

  if (body !== undefined && !finalHeaders.has('Content-Type')) {
    finalHeaders.set('Content-Type', 'application/json');
  }

  if (accessToken) {
    finalHeaders.set('Authorization', `Bearer ${accessToken}`);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: finalHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`API request failed with status ${response.status}`);
  }

  return (await response.json()) as ApiResponse<T>;
}
