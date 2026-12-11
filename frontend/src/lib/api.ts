import { mutate } from 'swr';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  token?: string;
}

export async function apiFetch<T>(
  path: string,
  { body, token, headers, ...init }: RequestOptions = {},
): Promise<T> {
  const requestHeaders = new Headers(headers);
  if (body !== undefined) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`/api${path}`, {
    ...init,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response));
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(payload.message)) {
      return payload.message.join(' ');
    }
    if (payload.message) {
      return payload.message;
    }
  } catch {
    // The error body was not JSON; fall back to the status text below.
  }
  return response.statusText || `Request failed with status ${response.status}`;
}

function isCatalogueKey(key: unknown): boolean {
  if (typeof key === 'string') {
    return key.startsWith('/events');
  }
  return Array.isArray(key) && key[0] === '/bookings/me';
}

/** Event lists and seat counts change whenever a booking is made or cancelled. */
export function revalidateCatalogue() {
  return mutate((key: unknown) => isCatalogueKey(key));
}
