/**
 * Única fuente de verdad (frontend): owner ≡ admin para facturación, export y UI de suscripción.
 */

const KNOWN_ROLES = new Set(["owner", "admin", "residente", "compras"]);

function warnUnknownRoleIfDev(role: string | null | undefined, normalized: string): void {
  if (process.env.NODE_ENV === "production") return;
  if (!normalized) return;
  if (KNOWN_ROLES.has(normalized)) return;
  console.warn("[accountRole] Unknown role detected:", role);
}

export const isAccountAdminRole = (role?: string | null): boolean => {
  const r = (role ?? "").trim().toLowerCase();
  if (!r) return false;
  if (r === "owner" || r === "admin") return true;
  warnUnknownRoleIfDev(role, r);
  return false;
};

export const isOperationalRole = (role?: string | null): boolean =>
  !isAccountAdminRole(role);
