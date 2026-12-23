/**
 * Permissions Controller
 * GET /permissions - List all (admin) or current role permissions
 * GET /permissions/me - Current user's role permissions
 * PATCH /permissions/:id - Update permission (admin only)
 */

import { Request, Response } from 'express';
import {
  listAllPermissions,
  getPermissionsForRole,
  updatePermission,
} from './permissions.service';
import { isAccountAdminRole } from '../../core/organizations/accountRole';
import { logAppError, logAppInfo } from '../../core/logging/logger';

export async function listPermissionsHandler(req: Request, res: Response): Promise<void> {
  try {
    const role = req.role as string | undefined;
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }
    if (isAccountAdminRole(role)) {
      const permissions = await listAllPermissions(organizationId);
      res.json({ permissions });
    } else {
      const permissions = await getPermissionsForRole(role ?? '', organizationId);
      res.json({ permissions });
    }
  } catch (err) {
    logAppError('Permissions.list', err, {
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      role: req.role as string | undefined,
    });
    res.status(500).json({
      error: 'Error al listar permisos',
      message: err instanceof Error ? err.message : 'Error desconocido',
    });
  }
}

export async function getMyPermissionsHandler(req: Request, res: Response): Promise<void> {
  try {
    const role = req.role as string | undefined;
    const permissions = await getPermissionsForRole(
      role ?? '',
      req.organizationId
    );
    res.json({ permissions });
  } catch (err) {
    logAppError('Permissions.me', err, {
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      role: req.role as string | undefined,
    });
    res.status(500).json({
      error: 'Error al obtener permisos',
      message: err instanceof Error ? err.message : 'Error desconocido',
    });
  }
}

export async function updatePermissionHandler(req: Request, res: Response): Promise<void> {
  try {
    const role = req.role as string | undefined;
    if (!isAccountAdminRole(role)) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Solo administradores pueden editar permisos.',
      });
      return;
    }
    const organizationId = req.organizationId?.trim();
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }

    const { id } = req.params;
    const body = req.body as Record<string, unknown>;
    const data: Record<string, boolean> = {};
    if (typeof body.canView === 'boolean') data.canView = body.canView;
    if (typeof body.canCreate === 'boolean') data.canCreate = body.canCreate;
    if (typeof body.canEdit === 'boolean') data.canEdit = body.canEdit;
    if (typeof body.canDelete === 'boolean') data.canDelete = body.canDelete;
    if (typeof body.canApprove === 'boolean') data.canApprove = body.canApprove;
    if (Object.keys(data).length === 0) {
      res.status(400).json({ error: 'Validation error', message: 'No hay cambios que guardar.' });
      return;
    }
    const result = await updatePermission(id, data, organizationId);
    if (!result.ok && result.reason === 'admin_lockout') {
      res.status(400).json({
        error: 'Validation error',
        message: 'El administrador no puede quitarse el acceso a la configuración de la empresa.',
      });
      return;
    }
    if (!result.ok) {
      res.status(403).json({
        error: 'Forbidden',
        message:
          'No se encontró el permiso o no pertenece a tu organización.',
      });
      return;
    }
    const updated = result.permission;
    logAppInfo('Permissions.update', 'Role permission updated', {
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      permissionId: id,
      targetRole: updated.role,
      resource: updated.resource,
      changedFields: Object.keys(data).join(','),
    });
    res.json(updated);
  } catch (err) {
    logAppError('Permissions.update', err, {
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      permissionId: req.params.id,
    });
    res.status(500).json({
      error: 'Error al actualizar permiso',
      message: err instanceof Error ? err.message : 'Error desconocido',
    });
  }
}
