/**
 * Organization Users Controller
 * GET /organization/users
 * PATCH /organization/users/:userId/role
 * DELETE /organization/users/:userId
 * POST /organization/invite
 * GET /organization/invitations
 */

import { Request, Response } from 'express';
import {
  listOrganizationUsers,
  updateUserRole,
  removeUserFromOrganization,
  createInvitation,
  listInvitations,
} from './organization.users.service';
import { isAccountAdminRole } from '../../../core/organizations/accountRole';
import { logAppError, logAppInfo } from '../../../core/logging/logger';

function getMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Error desconocido';
}

export async function listUsersHandler(req: Request, res: Response): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }

    const users = await listOrganizationUsers(organizationId);
    // La lista de usuarios la usan otras pantallas; las invitaciones (con su token) solo el administrador.
    const invitations = isAccountAdminRole(req.role)
      ? await listInvitations(organizationId)
      : [];
    res.json({ users, invitations });
  } catch (err) {
    logAppError('OrgUsers.list', err, {
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
    });
    res.status(500).json({ error: 'Error al listar usuarios', message: getMessage(err) });
  }
}

export async function updateRoleHandler(req: Request, res: Response): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }

    const { userId } = req.params;
    const body = req.body as { role?: string };
    const role = body.role?.trim();

    if (!role) {
      res.status(400).json({
        error: 'Validation error',
        message: 'role is required',
      });
      return;
    }

    const result = await updateUserRole(organizationId, userId, role);
    if (!result.ok) {
      if (result.reason === 'invalid_role') {
        res.status(400).json({
          error: 'Validation error',
          message: 'Rol no válido',
        });
        return;
      }
      if (result.reason === 'owner_immutable') {
        res.status(400).json({
          error: 'Validation error',
          message: 'No se puede cambiar el rol del propietario',
        });
        return;
      }
      res.status(404).json({
        error: 'Not found',
        message: 'Usuario no encontrado en la organización',
      });
      return;
    }

    logAppInfo('OrgUsers.updateRole', 'Organization user role updated', {
      organizationId,
      actorUserId: req.user?.id,
      targetUserId: userId,
      role,
    });

    res.json(result.user);
  } catch (err) {
    logAppError('OrgUsers.updateRole', err, {
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      targetUserId: req.params.userId,
    });
    res.status(500).json({ error: 'Error al actualizar rol', message: getMessage(err) });
  }
}

export async function removeUserHandler(req: Request, res: Response): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }

    const { userId } = req.params;
    const actorUserId = req.user?.id;
    const removed = await removeUserFromOrganization(
      organizationId,
      userId,
      actorUserId
    );

    if (removed === 'self') {
      res.status(400).json({
        error: 'Validation error',
        message: 'No puedes eliminarte a ti mismo desde aquí',
      });
      return;
    }
    if (removed === 'owner') {
      res.status(400).json({
        error: 'Validation error',
        message: 'No se puede eliminar al propietario de la organización',
      });
      return;
    }
    if (!removed) {
      res.status(404).json({
        error: 'Not found',
        message: 'Usuario no encontrado en la organización',
      });
      return;
    }

    logAppInfo('OrgUsers.remove', 'Organization user removed', {
      organizationId,
      actorUserId,
      targetUserId: userId,
    });

    res.json({ success: true });
  } catch (err) {
    logAppError('OrgUsers.remove', err, {
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
      targetUserId: req.params.userId,
    });
    res.status(500).json({ error: 'Error al eliminar usuario', message: getMessage(err) });
  }
}

export async function inviteUserHandler(req: Request, res: Response): Promise<void> {
  try {
    const organizationId = req.organizationId;
    if (!organizationId) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Debes pertenecer a una organización.',
      });
      return;
    }

    const body = req.body as { email?: string; role?: string };
    const email = body.email?.trim();
    const role = body.role?.trim();

    if (!email) {
      res.status(400).json({
        error: 'Validation error',
        message: 'email is required',
      });
      return;
    }

    if (!role) {
      res.status(400).json({
        error: 'Validation error',
        message: 'Elige el puesto de la persona (role es requerido).',
      });
      return;
    }

    const result = await createInvitation(organizationId, email, role);

    if ('error' in result) {
      res.status(400).json({
        error: 'Validation error',
        message: result.error,
      });
      return;
    }

    const response =
      process.env.NODE_ENV === 'production'
        ? { id: result.id, email: result.email, role: result.role, expiresAt: result.expiresAt, createdAt: result.createdAt }
        : result;

    logAppInfo('OrgUsers.invite', 'Organization invitation created', {
      organizationId,
      actorUserId: req.user?.id,
      invitationId: result.id,
      role: result.role,
    });

    res.status(201).json(response);
  } catch (err) {
    logAppError('OrgUsers.invite', err, {
      organizationId: req.organizationId,
      actorUserId: req.user?.id,
    });
    res.status(500).json({ error: 'Error al crear invitación', message: getMessage(err) });
  }
}
