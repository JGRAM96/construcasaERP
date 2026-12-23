/**
 * Correo verificado → fila en `users`, y quién tiene derecho a entrar.
 */

import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { runWithBypassOrganizationScope } from "../db/organizationContext";
import { runSystemRawQueryAsync } from "../db/rawSqlScope";
import { ApiError } from "../http/apiError";
import { ErrorCodes } from "../http/errorCodes";
import { logAppInfo } from "../logging/logger";
import { isInitialAdminEmail } from "./authConfig";
import { normalizeEmail } from "./email";

export type AccessUser = { id: string; email: string };

type Db = Pick<Prisma.TransactionClient, "user" | "organizationInvitation">;

/**
 * Candado de base de datos que dura lo que la transacción.
 * Hace que las peticiones simultáneas de alta pasen de una en una.
 */
export async function lockForTransaction(
  tx: Prisma.TransactionClient,
  key: string
): Promise<void> {
  await runSystemRawQueryAsync(async () => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}::text))`;
  });
}

/**
 * `mode: "insensitive"` se traduce a ILIKE, donde `_` y `%` son comodines
 * ("ana_ruiz@x.com" encontraría "anaxruiz@x.com"). Por eso siempre se vuelve a comparar aquí.
 */
function sameEmail<T extends { email: string }>(rows: T[], email: string): T[] {
  return rows.filter((r) => normalizeEmail(r.email) === email);
}

async function findUserByEmail(db: Db, email: string) {
  const rows = sameEmail(
    await db.user.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      select: {
        id: true,
        email: true,
        organizationMemberships: { select: { id: true }, take: 1 },
      },
      orderBy: { createdAt: "asc" },
    }),
    email
  );
  const user = rows.find((r) => r.organizationMemberships.length > 0) ?? rows[0];
  return user
    ? { id: user.id, isMember: user.organizationMemberships.length > 0 }
    : null;
}

/** Invitaciones vigentes de ese correo, la más reciente primero. */
export async function findValidInvitations(db: Db, email: string) {
  return sameEmail(
    await db.organizationInvitation.findMany({
      where: {
        email: { equals: email, mode: "insensitive" },
        expiresAt: { gt: new Date() },
      },
      include: { organization: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    email
  );
}

/**
 * Alta de la membresía y consumo de la invitación. Si ya era miembro conserva su rol:
 * una invitación no sirve para cambiarlo.
 */
export async function consumeInvitation(
  tx: Prisma.TransactionClient,
  invitation: { id: string; organizationId: string; role: string },
  userId: string
): Promise<{ organizationId: string; role: string } | null> {
  // Primero se consume: si otra petición ya la usó, count = 0 y no se da acceso.
  const used = await tx.organizationInvitation.deleteMany({
    where: {
      id: invitation.id,
      organizationId: invitation.organizationId,
      expiresAt: { gt: new Date() },
    },
  });
  if (used.count !== 1) return null;

  const membership = await tx.organizationUser.upsert({
    where: {
      organizationId_userId: { organizationId: invitation.organizationId, userId },
    },
    create: { organizationId: invitation.organizationId, userId, role: invitation.role },
    update: {},
    select: { organizationId: true, role: true },
  });
  return membership;
}

function notAllowed(): ApiError {
  return new ApiError(
    403,
    ErrorCodes.USER_NOT_ALLOWED,
    "Tu correo no tiene acceso a este sistema. Pide al administrador que te invite."
  );
}

/**
 * Entra quien ya es miembro, quien tiene invitación vigente (se acepta sola) o INITIAL_ADMIN_EMAIL.
 * Se consulta en cada petición: al quitar a alguien de la organización deja de entrar de inmediato.
 */
export async function resolveAccessUser(email: string): Promise<AccessUser> {
  return runWithBypassOrganizationScope(async () => {
    const isAdmin = isInitialAdminEmail(email);

    const known = await findUserByEmail(prisma, email);
    if (known && (known.isMember || isAdmin)) return { id: known.id, email };

    if (!isAdmin && (await findValidInvitations(prisma, email)).length === 0) {
      throw notAllowed();
    }

    const { id, joined } = await prisma.$transaction(
      async (tx) => {
        await lockForTransaction(tx, `access-user:${email}`);

        // Otra petición pudo terminar el alta mientras esperábamos el candado.
        const existing = await findUserByEmail(tx, email);
        if (existing?.isMember) return { id: existing.id, joined: null };

        const [invitation] = await findValidInvitations(tx, email);
        if (!invitation && !isAdmin) throw notAllowed();

        const userId =
          existing?.id ??
          (await tx.user.create({ data: { email, name: null }, select: { id: true } })).id;

        const membership = invitation
          ? await consumeInvitation(tx, invitation, userId)
          : null;
        if (!membership && !isAdmin) throw notAllowed();
        return { id: userId, joined: membership };
      },
      { maxWait: 10_000, timeout: 15_000 }
    );

    if (joined) {
      logAppInfo("auth.invitation", "Invitación aceptada al entrar", {
        userId: id,
        organizationId: joined.organizationId,
        role: joined.role,
      });
    }
    return { id, email };
  });
}
