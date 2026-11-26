/**
 * Comprueba membresía explícita usuario ↔ organización.
 * Fuente de verdad para autorización multi-tenant (sin inferir org).
 */

import { prisma } from '../db/prisma';
import { runWithBypassOrganizationScope } from '../db/organizationContext';

export type OrganizationMembership = {
  organizationId: string;
  role: string;
};

/**
 * Devuelve la membresía si el usuario pertenece a la organización; si no, null.
 */
export async function assertOrganizationAccess(
  userId: string,
  organizationId: string
): Promise<OrganizationMembership | null> {
  const id = organizationId?.trim();
  if (!userId || !id) return null;

  return runWithBypassOrganizationScope(async () => {
    const row = await prisma.organizationUser.findFirst({
      where: { userId, organizationId: id },
      select: { organizationId: true, role: true },
    });
    if (!row) return null;
    return { organizationId: row.organizationId, role: row.role };
  });
}
