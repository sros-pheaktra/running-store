export type AppRole = 'admin' | 'staff' | 'customer';

/** Normalizes app_metadata.role case-insensitively; unknown roles are customers. */
export function normalizeRole(raw: unknown): AppRole {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'admin') return 'admin';
  if (value === 'staff') return 'staff';
  return 'customer';
}

export function defaultDestinationForRole(raw: unknown): string {
  const role = normalizeRole(raw);
  return role === 'admin' || role === 'staff'
    ? '/admin?section=overview'
    : '/catalog';
}
