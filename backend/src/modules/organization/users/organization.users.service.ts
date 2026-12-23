/**
 * Organization Users Service
 * Manages organization members and invitations.
 */

import { randomUUID } from 'crypto';
import { prisma } from '../../../core/db/prisma';
import { sendInvitationEmail } from '../../../core/email/email.service';
import { normalizeEmail } from '../../../core/auth/email';
import { logAppError } from '../../../core/logging/logger';

/** Roles que se pueden asignar por invitación o edición (no `owner`). */
export const ASSIGNABLE_ORG_ROLES = [
  'admin',
  'residente',
  'compras',
  'member',
] as const;

function isAssignableRole(role: string): role is (typeof ASSIGNABLE_ORG_ROLES)[number] {
  return (ASSIGNABLE_ORG_ROLES as readonly string[]).includes(role);
}

export type OrgUserWithDetails = {
  id: string;
  userId: string;
  role: string;
  createdAt: Date | null;
  user: {
    id: string;
    email: string;
    name: string | null;
  };
};

export async function listOrganizationUsers(
  organizationId: string
): Promise<OrgUserWithDetails[]> {
  const memberships = await prisma.organizationUser.findMany({
    where: { organizationId },
    include: {
      user: {
        select: { id: true, email: true, name: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return memberships.map((m) => ({
    id: m.id,
    userId: m.userId,
    role: m.role,
    createdAt: m.createdAt,
    user: m.user,
  }));
}

export type UpdateUserRoleResult =
  | { ok: true; user: OrgUserWithDetails }
  | {
      ok: false;
      reason: 'not_found' | 'invalid_role' | 'owner_immutable';
    };

export async function updateUserRole(
  organizationId: string,
  userId: string,
  newRole: string
): Promise<UpdateUserRoleResult> {
  const role = newRole?.toLowerCase().trim();
  if (!isAssignableRole(role)) {
    return { ok: false, reason: 'invalid_role' };
  }

  const org = await prisma.organization.findFirst({
    where: { id: organizationId },
    select: { ownerId: true },
  });
  if (!org) return { ok: false, reason: 'not_found' };

  if (org.ownerId === userId) {
    return { ok: false, reason: 'owner_immutable' };
  }

  const membership = await prisma.organizationUser.findFirst({
    where: { organizationId, userId },
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  if (!membership) return { ok: false, reason: 'not_found' };

  if (membership.role === 'owner') {
    return { ok: false, reason: 'owner_immutable' };
  }

  const up = await prisma.organizationUser.updateMany({
    where: { id: membership.id, organizationId },
    data: { role },
  });
  if (up.count !== 1) return { ok: false, reason: 'not_found' };
  const updated = await prisma.organizationUser.findFirst({
    where: { id: membership.id, organizationId },
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  if (!updated) return { ok: false, reason: 'not_found' };
  return {
    ok: true,
    user: {
      id: updated.id,
      userId: updated.userId,
      role: updated.role,
      createdAt: updated.createdAt,
      user: updated.user,
    },
  };
}

export async function removeUserFromOrganization(
  organizationId: string,
  userId: string,
  actorUserId?: string
): Promise<boolean | 'owner' | 'self'> {
  if (actorUserId && actorUserId === userId) {
    return 'self';
  }

  const org = await prisma.organization.findFirst({
    where: { id: organizationId },
    select: { ownerId: true },
  });
  if (org?.ownerId === userId) return 'owner';

  const membership = await prisma.organizationUser.findFirst({
    where: { organizationId, userId },
    include: { user: { select: { email: true } } },
  });
  if (!membership) return false;

  // Una invitación pendiente lo volvería a dar de alta al entrar.
  const invitations = await prisma.organizationInvitation.findMany({
    where: { organizationId },
    select: { id: true, email: true },
  });
  const email = normalizeEmail(membership.user.email);
  const staleIds = invitations
    .filter((i) => normalizeEmail(i.email) === email)
    .map((i) => i.id);
  if (staleIds.length > 0) {
    await prisma.organizationInvitation.deleteMany({
      where: { id: { in: staleIds }, organizationId },
    });
  }

  const del = await prisma.organizationUser.deleteMany({
    where: { id: membership.id, organizationId },
  });
  return del.count === 1;
}

export type InvitationRecord = {
  id: string;
  email: string;
  role: string;
  token: string | null;
  expiresAt: Date;
  createdAt: Date;
};

export async function createInvitation(
  organizationId: string,
  email: string,
  role: string
): Promise<InvitationRecord | { error: string }> {
  const trimmedEmail = normalizeEmail(email);
  if (!trimmedEmail) {
    return { error: 'El correo no es válido' };
  }
  const roleNorm = role?.toLowerCase().trim() || 'member';
  if (!isAssignableRole(roleNorm)) {
    return {
      error: `Rol inválido. Use: ${ASSIGNABLE_ORG_ROLES.join(', ')}`,
    };
  }

  const members = await prisma.organizationUser.findMany({
    where: { organizationId },
    select: { user: { select: { email: true } } },
  });
  if (members.some((m) => normalizeEmail(m.user.email) === trimmedEmail)) {
    return { error: 'El usuario ya es miembro de la organización' };
  }

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);
  const token = randomUUID();

  const inv = await prisma.organizationInvitation.upsert({
    where: {
      organizationId_email: { organizationId, email: trimmedEmail },
    },
    create: {
      organizationId,
      email: trimmedEmail,
      role: roleNorm,
      token,
      expiresAt,
    },
    update: { role: roleNorm, token, expiresAt },
    select: { id: true, email: true, role: true, token: true, expiresAt: true, createdAt: true },
  });

  const org = await prisma.organization.findFirst({
    where: { id: organizationId },
    select: { name: true, owner: { select: { email: true } } },
  });

  try {
    await sendInvitationEmail({
      toEmail: trimmedEmail,
      organizationName: org?.name ?? 'tu empresa',
      inviterName: org?.owner?.email ?? 'El administrador',
      token: inv.token ?? '',
    });
  } catch (err) {
    logAppError('organizationUsers.createInvitation.email', err, {
      invitationId: inv.id,
    });
  }

  return inv;
}

export async function listInvitations(
  organizationId: string
): Promise<InvitationRecord[]> {
  const rows = await prisma.organizationInvitation.findMany({
    where: { organizationId },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    token: r.token,
    expiresAt: r.expiresAt,
    createdAt: r.createdAt,
  }));
}
