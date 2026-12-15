import { API_BASE, getAuthHeaders } from '../../services/api';

/** Authenticated JSON request helper for /api/admin/* endpoints. */
export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const authHeaders = await getAuthHeaders();
  let res: Response;

  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
        ...authHeaders,
      },
    });
  } catch {
    throw new Error(`Cannot reach the API server at ${API_BASE}.`);
  }

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // Handled below with a clean fallback message.
  }

  if (!res.ok || !json?.success) {
    if (res.status === 401) {
      throw new Error(json?.message || 'Your session has expired. Please sign in again.');
    }
    throw new Error(json?.message || `Request failed (${res.status})`);
  }

  return json.data as T;
}
