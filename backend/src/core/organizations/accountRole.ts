/**
 * Única fuente de verdad: roles de cuenta (owner/admin) vs operativos (residente, compras, …).
 * No altera el modelo de datos; solo centraliza comparaciones.
 */

const KNOWN_ROLES = new Set(["owner", "admin", "residente", "compras"]);

function warnUnknownRoleIfDev(role: string | null | undefined, normalized: string): void {
  if (process.env.NODE_ENV === "production") return;
  if (!normalized) return;
  if (KNOWN_ROLES.has(normalized)) return;
  console.warn("[accountRole] Unknown role detected:", role);
}

/** owner y admin tienen los mismos privilegios de facturación, export y gates de suscripción. */
export function isAccountAdminRole(role?: string | null): boolean {
  const r = (role ?? "").trim().toLowerCase();
  if (!r) return false;
  if (r === "owner" || r === "admin") return true;
  warnUnknownRoleIfDev(role, r);
  return false;
}

/** Complemento lógico de `isAccountAdminRole` (vacío → no es cuenta admin). */
export function isOperationalRole(role?: string | null): boolean {
  return !isAccountAdminRole(role);
}
