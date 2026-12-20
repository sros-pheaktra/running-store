import { API_BASE, getAuthHeaders } from '../../services/api';
import { supabase } from '../../lib/supabase';

const SESSION_EXPIRED_MESSAGE = 'Your session has expired. Please sign in again.';

async function clearLocalSession() {
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Ignore sign-out cleanup failures; the caller still gets a clear auth error.
  }
}

async function sendAdminRequest(
  path: string,
  init: RequestInit | undefined,
  authHeaders: Record<string, string>
): Promise<Response> {
  try {
    return await fetch(`${API_BASE}${path}`, {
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
}

/** Authenticated JSON request helper for /api/admin/* endpoints. */
export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let authHeaders = await getAuthHeaders();

  // Never call a protected admin endpoint without a token; force a clean sign-in instead
  // of surfacing the raw "Missing authorization token" API response.
  if (!authHeaders.Authorization) {
    await clearLocalSession();
    throw new Error(SESSION_EXPIRED_MESSAGE);
  }

  let res = await sendAdminRequest(path, init, authHeaders);

  // Expired access tokens get one refresh + retry before we drop the local session.
  if (res.status === 401) {
    const refreshedHeaders = await getAuthHeaders(true);
    if (refreshedHeaders.Authorization) {
      res = await sendAdminRequest(path, init, refreshedHeaders);
    }
    if (res.status === 401) {
      await clearLocalSession();
      throw new Error(SESSION_EXPIRED_MESSAGE);
    }
  }

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // Handled below with a clean fallback message.
  }

  if (!res.ok || !json?.success) {
    throw new Error(json?.message || `Request failed (${res.status})`);
  }

  return json.data as T;
}
