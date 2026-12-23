/**
 * Permissions Service
 * Manages RolePermission records for configurable role-based access.
 */

import type { RolePermission } from '@prisma/client';
import { prisma } from '../../core/db/prisma';
import { isAccountAdminRole } from '../../core/organizations/accountRole';

const RESOURCES = [
  'workers',
  'payroll',
  'attendance',
  'orders',
  'projects',
  'subcontracts',
  'estimations',
  'reports',
  'contracts',
  'materials',
  'organization',
  'financial',
  /** INE, NSS, contratos firmados, CURP y sueldo del trabajador. */
  'worker_documents',
] as const;
const ROLES = ['admin', 'residente', 'compras'] as const;

export type Resource = (typeof RESOURCES)[number];
export type Role = (typeof ROLES)[number];

export type RolePermissionRecord = {
  id: string;
  role: string;
  resource: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
};

/** Normalize backend role (owner/admin -> admin en matriz RBAC) */
function normalizeRole(role: string): string {
  const trimmed = (role ?? '').trim();
  if (isAccountAdminRole(trimmed)) return 'admin';
  return trimmed.toLowerCase();
}

/**
 * Lee un permiso por rol+recurso: primero fila de la organización (si hay orgId),
 * si no existe usa la fila global (`organization_id` NULL).
 */
export async function findRolePermissionWithOrgFallback(
  normalizedRole: string,
  resource: string,
  organizationId: string | null | undefined
): Promise<RolePermission | null> {
  const orgId =
    typeof organizationId === 'string' && organizationId.trim() !== ''
      ? organizationId.trim()
      : null;

  if (orgId) {
    const row = await prisma.rolePermission.findFirst({
      where: {
        role: normalizedRole,
        resource,
        organizationId: orgId,
      },
    });
    if (row) {
      return row;
    }
  }

  return prisma.rolePermission.findFirst({
    where: {
      role: normalizedRole,
      resource,
      organizationId: null,
    },
  });
}

/** Por rol y recurso gana la fila de la organización sobre la global. */
function preferOrganizationRows(rows: RolePermission[]): RolePermission[] {
  const byKey = new Map<string, RolePermission>();
  for (const row of rows) {
    const key = `${row.role}/${row.resource}`;
    if (!byKey.has(key) || row.organizationId !== null) byKey.set(key, row);
  }
  return [...byKey.values()].sort(
    (a, b) => a.role.localeCompare(b.role) || a.resource.localeCompare(b.resource)
  );
}

/** Permisos vigentes de todos los puestos en una organización (pantalla de configuración). */
export async function listAllPermissions(
  organizationId: string
): Promise<RolePermissionRecord[]> {
  const rows = await prisma.rolePermission.findMany({
    where: { OR: [{ organizationId }, { organizationId: null }] },
  });
  return preferOrganizationRows(rows).map(mapRolePermissionRecord);
}

/**
 * Permisos para un rol: filas de la org actual + globales; por recurso gana la fila
 * específica de org sobre la global.
 */
export async function getPermissionsForRole(
  role: string,
  organizationId?: string | null
): Promise<RolePermissionRecord[]> {
  const normalized = normalizeRole(role);
  const orgId =
    typeof organizationId === 'string' && organizationId.trim() !== ''
      ? organizationId.trim()
      : null;

  const rows = await prisma.rolePermission.findMany({
    where: orgId
      ? {
          role: normalized,
          OR: [{ organizationId: orgId }, { organizationId: null }],
        }
      : {
          role: normalized,
          organizationId: null,
        },
  });

  return preferOrganizationRows(rows).map(mapRolePermissionRecord);
}

function mapRolePermissionRecord(
  r: RolePermission
): RolePermissionRecord {
  return {
    id: r.id,
    role: r.role,
    resource: r.resource,
    canView: r.canView,
    canCreate: r.canCreate,
    canEdit: r.canEdit,
    canDelete: r.canDelete,
    canApprove: r.canApprove,
  };
}

function pickPermissionPatch(
  data: Partial<
    Pick<
      RolePermissionRecord,
      'canView' | 'canCreate' | 'canEdit' | 'canDelete' | 'canApprove'
    >
  >
): Partial<
  Pick<
    RolePermission,
    'canView' | 'canCreate' | 'canEdit' | 'canDelete' | 'canApprove'
  >
> {
  return {
    ...(data.canView !== undefined && { canView: data.canView }),
    ...(data.canCreate !== undefined && { canCreate: data.canCreate }),
    ...(data.canEdit !== undefined && { canEdit: data.canEdit }),
    ...(data.canDelete !== undefined && { canDelete: data.canDelete }),
    ...(data.canApprove !== undefined && { canApprove: data.canApprove }),
  };
}

export type UpdatePermissionResult =
  | { ok: true; permission: RolePermissionRecord }
  | { ok: false; reason: 'not_found' | 'admin_lockout' };

/**
 * Cambia un permiso solo para `organizationId`. Si `id` es de la fila global, esta no se toca:
 * se crea (o actualiza) la copia de la organización, que tiene prioridad.
 */
export async function updatePermission(
  id: string,
  data: Parameters<typeof pickPermissionPatch>[0],
  organizationId: string
): Promise<UpdatePermissionResult> {
  const existing = await prisma.rolePermission.findFirst({
    where: { id, OR: [{ organizationId }, { organizationId: null }] },
  });
  if (!existing) return { ok: false, reason: 'not_found' };

  const patch = pickPermissionPatch(data);
  // Sin esto el administrador se quedaría sin poder volver a esta pantalla.
  if (
    existing.role === 'admin' &&
    existing.resource === 'organization' &&
    (patch.canView === false || patch.canEdit === false)
  ) {
    return { ok: false, reason: 'admin_lockout' };
  }

  const { role, resource, canView, canCreate, canEdit, canDelete, canApprove } = existing;
  const permission = await prisma.rolePermission.upsert({
    where: { organizationId_role_resource: { organizationId, role, resource } },
    create: {
      organizationId,
      role,
      resource,
      canView,
      canCreate,
      canEdit,
      canDelete,
      canApprove,
      ...patch,
    },
    update: patch,
  });
  return { ok: true, permission: mapRolePermissionRecord(permission) };
}

export { RESOURCES, ROLES };
