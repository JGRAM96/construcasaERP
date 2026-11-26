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
  const r = trimmed.toLowerCase();
  return r || 'admin';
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

/** Get all role permissions (admin only for config UI) */
export async function listAllPermissions(): Promise<RolePermissionRecord[]> {
  const rows = await prisma.rolePermission.findMany({
    orderBy: [{ role: 'asc' }, { resource: 'asc' }],
  });
  return rows.map((r): RolePermissionRecord => ({
    id: r.id,
    role: r.role,
    resource: r.resource,
    canView: r.canView,
    canCreate: r.canCreate,
    canEdit: r.canEdit,
    canDelete: r.canDelete,
    canApprove: r.canApprove,
  }));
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
    orderBy: [{ resource: 'asc' }],
  });

  const byResource = new Map<string, RolePermission>();
  for (const r of rows) {
    const prev = byResource.get(r.resource);
    if (!prev) {
      byResource.set(r.resource, r);
      continue;
    }
    const prevGlobal = prev.organizationId === null;
    const currGlobal = r.organizationId === null;
    if (prevGlobal && !currGlobal) {
      byResource.set(r.resource, r);
    }
  }

  return [...byResource.values()]
    .sort((a, b) => a.resource.localeCompare(b.resource))
    .map((r): RolePermissionRecord => ({
      id: r.id,
      role: r.role,
      resource: r.resource,
      canView: r.canView,
      canCreate: r.canCreate,
      canEdit: r.canEdit,
      canDelete: r.canDelete,
      canApprove: r.canApprove,
    }));
}

function sameOrganizationId(
  rowOrgId: string | null | undefined,
  requestOrgId: string
): boolean {
  const req = requestOrgId.trim().toLowerCase();
  if (!req) return false;
  const row = rowOrgId?.trim().toLowerCase() ?? '';
  return row !== '' && row === req;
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

/**
 * Actualiza por id solo si la fila pertenece a `organizationId` (no permite editar filas globales
 * ni filas de otra organización).
 */
export async function updatePermission(
  id: string,
  data: Partial<
    Pick<
      RolePermissionRecord,
      'canView' | 'canCreate' | 'canEdit' | 'canDelete' | 'canApprove'
    >
  >,
  organizationId: string
): Promise<RolePermissionRecord | null> {
  const orgTrim = organizationId.trim();
  if (!orgTrim) {
    return null;
  }

  const existing = await prisma.rolePermission.findFirst({
    where: { id },
  });
  if (!existing) {
    return null;
  }
  if (!sameOrganizationId(existing.organizationId, orgTrim)) {
    return null;
  }

  const patch = pickPermissionPatch(data);
  if (Object.keys(patch).length === 0) {
    return mapRolePermissionRecord(existing);
  }

  const updated = await prisma.rolePermission.update({
    where: { id },
    data: patch,
  });
  return mapRolePermissionRecord(updated);
}

/**
 * Actualiza por clave (role, resource, organizationId). Opcional para rutas futuras;
 * no expuesto aún como endpoint HTTP.
 */
export async function updatePermissionForOrg(
  role: string,
  resource: string,
  organizationId: string,
  data: Partial<
    Pick<
      RolePermissionRecord,
      'canView' | 'canCreate' | 'canEdit' | 'canDelete' | 'canApprove'
    >
  >
): Promise<RolePermissionRecord | null> {
  const orgTrim = organizationId.trim();
  if (!orgTrim) {
    return null;
  }

  const normalized = normalizeRole(role);
  const patch = pickPermissionPatch(data);
  if (Object.keys(patch).length === 0) {
    const row = await prisma.rolePermission.findUnique({
      where: {
        organizationId_role_resource: {
          organizationId: orgTrim,
          role: normalized,
          resource,
        },
      },
    });
    return row ? mapRolePermissionRecord(row) : null;
  }

  try {
    const updated = await prisma.rolePermission.update({
      where: {
        organizationId_role_resource: {
          organizationId: orgTrim,
          role: normalized,
          resource,
        },
      },
      data: patch,
    });
    return mapRolePermissionRecord(updated);
  } catch {
    return null;
  }
}

export { RESOURCES, ROLES };
