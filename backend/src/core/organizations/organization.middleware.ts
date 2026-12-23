/**
 * Organization Middleware
 * Resuelve la organización activa de la petición.
 *
 * Reglas:
 * - Con X-Organization-Id (o ?organizationId=) explícito: valida membresía; no adivina otra org.
 * - Sin header/query:
 *   - 0 orgs → solo si el sistema está vacío crea la organización inicial; si no, 403.
 *   - 1 org → usa esa única membresía (no hay ambigüedad).
 *   - 2+ orgs → 400 ORG_HEADER_REQUIRED (el cliente debe elegir, p. ej. con la misma prioridad que el middleware de Next).
 */

import { Request, Response, NextFunction } from 'express';
import { prisma } from '../db/prisma';
import { ApiError, isApiError, sendApiError, toSafeApiError } from '../http/apiError';
import { ErrorCodes } from '../http/errorCodes';
import {
  runWithBypassOrganizationScope,
  continueWithOrganizationContextForRequest,
} from '../db/organizationContext';
import { logAppError } from '../logging/logger';
import { assertOrganizationAccess } from './organizationAccess';
import { lockAndCountOrganizations } from './organizationCreation';
import { seedOrganizationWelcomeData } from '../../modules/organizations/services/organizationWelcomeSeed.service';

const ORG_HEADER = 'x-organization-id';
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function readExplicitOrganizationId(req: Request): string | null {
  const rawHeader = req.headers[ORG_HEADER] as string | undefined;
  const fromHeader = typeof rawHeader === 'string' ? rawHeader.trim() : '';
  if (fromHeader) return fromHeader;

  const q = req.query.organizationId;
  const fromQuery = typeof q === 'string' ? q.trim() : '';
  if (fromQuery) return fromQuery;

  return null;
}

/**
 * Primer arranque: crea la organización inicial. Si ya existe alguna, nadie recibe
 * una nueva de forma automática (POST /organizations queda para INITIAL_ADMIN_EMAIL).
 */
async function ensureFirstOrganizationForUser(
  user: Express.UserPayload
): Promise<{ organizationId: string; role: string }> {
  return runWithBypassOrganizationScope(async () => {
    const result = await prisma.$transaction(
      async (tx) => {
        const existingOrganizations = await lockAndCountOrganizations(tx);

        // Otra petición simultánea pudo crearla mientras esperábamos el candado.
        const membership = await tx.organizationUser.findFirst({
          where: { userId: user.id },
          select: { organizationId: true, role: true },
        });
        if (membership) return { ...membership, created: false };

        if (existingOrganizations > 0) {
          throw ApiError.organizationRequired(
            'Tu usuario no pertenece a ninguna organización.'
          );
        }

        const trialEndsAt = new Date();
        trialEndsAt.setDate(trialEndsAt.getDate() + 14);
        const org = await tx.organization.create({
          data: {
            name: `Empresa de ${user.email ?? user.id}`,
            ownerId: user.id,
            planType: 'BASIC',
            isTrial: true,
            trialEndsAt,
            users: { create: { userId: user.id, role: 'owner' } },
          },
        });
        return { organizationId: org.id, role: 'owner', created: true };
      },
      { maxWait: 10_000, timeout: 15_000 }
    );

    if (result.created) {
      try {
        await seedOrganizationWelcomeData(result.organizationId);
      } catch (e) {
        console.error('[welcomeSeed] auto-org:', e);
      }
    }
    return { organizationId: result.organizationId, role: result.role };
  });
}

async function resolveOrganization(
  req: Request,
  userId: string
): Promise<{ organizationId: string; role: string }> {
  const explicitOrgId = readExplicitOrganizationId(req);

  if (explicitOrgId) {
    // Un id mal formado haría fallar la consulta (columna uuid); se trata como organización ajena.
    const access = UUID_RE.test(explicitOrgId)
      ? await assertOrganizationAccess(userId, explicitOrgId)
      : null;
    if (!access) {
      throw ApiError.forbidden('No tienes acceso a esta organización');
    }
    return access;
  }

  const memberships = await runWithBypassOrganizationScope(() =>
    prisma.organizationUser.findMany({
      where: { userId },
      select: { organizationId: true, role: true },
      orderBy: { createdAt: 'asc' },
    })
  );

  if (memberships.length > 1) {
    throw new ApiError(
      400,
      ErrorCodes.ORG_HEADER_REQUIRED,
      'Tu cuenta tiene varias organizaciones. Envía el header X-Organization-Id con el UUID de la organización activa (debe coincidir con la selección en la app).'
    );
  }

  return memberships[0] ?? ensureFirstOrganizationForUser(req.user!);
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

  let resolved: { organizationId: string; role: string };
  try {
    resolved = await resolveOrganization(req, userId);
  } catch (err) {
    if (!isApiError(err)) logAppError('attachOrganizationId', err, { userId });
    sendApiError(res, toSafeApiError(err));
    return;
  }

  req.organizationId = resolved.organizationId;
  req.role = resolved.role;
  await continueWithOrganizationContextForRequest(resolved.organizationId, res, next);
}
