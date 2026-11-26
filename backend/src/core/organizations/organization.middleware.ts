/**
 * Organization Middleware
 * Resuelve la organización activa de la petición.
 *
 * Reglas:
 * - Con X-Organization-Id (o ?organizationId=) explícito: valida membresía; no adivina otra org.
 * - Sin header/query:
 *   - 0 orgs → auto-crea org BASIC (primer acceso) o reutiliza la creada en carrera.
 *   - 1 org → usa esa única membresía (no hay ambigüedad).
 *   - 2+ orgs → 400 ORG_HEADER_REQUIRED (el cliente debe elegir, p. ej. con la misma prioridad que el middleware de Next).
 */

import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db/prisma';
import { ApiError, sendApiError } from '../http/apiError';
import { ErrorCodes } from '../http/errorCodes';
import {
  runWithBypassOrganizationScope,
  continueWithOrganizationContextForRequest,
} from '../db/organizationContext';
import { assertOrganizationAccess } from './organizationAccess';
import { seedOrganizationWelcomeData } from '../../modules/organizations/services/organizationWelcomeSeed.service';

const ORG_HEADER = 'x-organization-id';

function readExplicitOrganizationId(req: Request): string | null {
  const rawHeader = req.headers[ORG_HEADER] as string | undefined;
  const fromHeader = typeof rawHeader === 'string' ? rawHeader.trim() : '';
  if (fromHeader) return fromHeader;

  const q = req.query.organizationId;
  const fromQuery = typeof q === 'string' ? q.trim() : '';
  if (fromQuery) return fromQuery;

  return null;
}

async function ensureDefaultOrganizationForUser(
  req: Request
): Promise<{ organizationId: string; role: string }> {
  const authUserId = req.user!.id;
  const userEmail =
    (req.user as { email?: string | null })?.email?.trim() ||
    `sync-${authUserId}@users.internal`;

  return runWithBypassOrganizationScope(async () => {
    let dbUser = await prisma.user.findUnique({
      where: { id: authUserId },
    });

    if (!dbUser) {
      dbUser = await prisma.user.create({
        data: {
          id: authUserId,
          email: userEmail,
          name: null,
        },
      });
    }

    const existingMembership = await prisma.organizationUser.findFirst({
      where: { userId: authUserId },
      select: {
        organizationId: true,
        role: true,
      },
    });

    if (existingMembership) {
      return existingMembership;
    }

    const autoTrialEnds = new Date();
    autoTrialEnds.setDate(autoTrialEnds.getDate() + 14);

    const newOrg = await prisma.$transaction(async (tx) =>
      tx.organization.create({
        data: {
          name: `Empresa de ${userEmail}`,
          ownerId: dbUser!.id,
          planType: 'BASIC',
          isTrial: true,
          trialEndsAt: autoTrialEnds,
          users: {
            create: {
              userId: dbUser!.id,
              role: 'owner',
            },
          },
        },
      })
    );

    try {
      await seedOrganizationWelcomeData(newOrg.id);
    } catch (e) {
      console.error('[welcomeSeed] auto-org:', e);
    }

    return {
      organizationId: newOrg.id,
      role: 'owner',
    };
  });
}

export async function attachOrganizationId(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const userId = req.user?.id;
  if (!userId) {
    sendApiError(
      res,
      new ApiError(401, ErrorCodes.UNAUTHORIZED, 'Usuario no autenticado')
    );
    return;
  }

  const explicitOrgId = readExplicitOrganizationId(req);

  if (explicitOrgId) {
    const access = await assertOrganizationAccess(userId, explicitOrgId);
    if (!access) {
      sendApiError(
        res,
        ApiError.forbidden('No tienes acceso a esta organización')
      );
      return;
    }

    req.organizationId = access.organizationId;
    req.role = access.role;
    await continueWithOrganizationContextForRequest(access.organizationId, res, next);
    return;
  }

  const memberships = await runWithBypassOrganizationScope(() =>
    prisma.organizationUser.findMany({
      where: { userId },
      select: { organizationId: true, role: true },
      orderBy: { createdAt: 'asc' },
    })
  );

  if (memberships.length > 1) {
    sendApiError(
      res,
      new ApiError(
        400,
        ErrorCodes.ORG_HEADER_REQUIRED,
        'Tu cuenta tiene varias organizaciones. Envía el header X-Organization-Id con el UUID de la organización activa (debe coincidir con la selección en la app).'
      )
    );
    return;
  }

  let resolved: { organizationId: string; role: string };

  if (memberships.length === 1) {
    resolved = memberships[0]!;
  } else {
    resolved = await ensureDefaultOrganizationForUser(req);
  }

  req.organizationId = resolved.organizationId;
  req.role = resolved.role;
  await continueWithOrganizationContextForRequest(resolved.organizationId, res, next);
}
