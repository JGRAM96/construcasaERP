/**
 * Organizations Service
 * Manages multi-organization logic for the SaaS.
 */

import { OrganizationPlanType } from '@prisma/client';
import { prisma } from '../../../core/db/prisma';
import { runWithBypassOrganizationScope } from '../../../core/db/organizationContext';
import {
  getHighestPlanAmongOwnedOrganizations,
  getPlanDefinition,
} from '../../../core/plans/plan.service';
import {
  lockAndCountOrganizations,
  mayCreateOrganization,
} from '../../../core/organizations/organizationCreation';
import { seedOrganizationWelcomeData } from './organizationWelcomeSeed.service';

export interface CreateOrganizationResult {
  success: true;
  organization: {
    id: string;
    name: string;
    ownerId: string;
    planType: string;
    isTrial: boolean;
    trialEndsAt: Date | null;
  };
}

export interface CreateOrganizationError {
  success: false;
  error: string;
  message: string;
}

export type CreateOrganizationResponse =
  | CreateOrganizationResult
  | CreateOrganizationError;

/**
 * Garantiza fila en `users` antes de crear organización o membresía (FK en organization_user).
 * `upsert` evita carreras si varias peticiones llegan en paralelo.
 */
export async function ensureUserRowExists(
  userId: string,
  emailFromAuth: string | null | undefined
): Promise<void> {
  const email =
    typeof emailFromAuth === 'string' && emailFromAuth.trim()
      ? emailFromAuth.trim()
      : `sync-${userId}@users.internal`;
  await prisma.user.upsert({
    where: { id: userId },
    create: { id: userId, email, name: null },
    update: {},
  });
}

/**
 * Creates a new organization (plan por defecto BASIC).
 * Límite de cuántas orgs puede poseer el usuario según el plan más alto entre sus orgs actuales.
 */
export async function createOrganization(
  userId: string,
  name: string,
  userEmail?: string | null
): Promise<CreateOrganizationResponse> {
  return runWithBypassOrganizationScope(async () =>
    createOrganizationInner(userId, name, userEmail)
  );
}

async function createOrganizationInner(
  userId: string,
  name: string,
  userEmail?: string | null
): Promise<CreateOrganizationResponse> {
  const trimmedName = name?.trim();
  if (!trimmedName) {
    return {
      success: false,
      error: 'Validation error',
      message: 'Organization name is required',
    };
  }

  await ensureUserRowExists(userId, userEmail);

  const ownerTier = await getHighestPlanAmongOwnedOrganizations(userId);
  const maxOwned = getPlanDefinition(ownerTier).maxOwnedOrganizations;

  const trialEndsAt = new Date();
  trialEndsAt.setDate(trialEndsAt.getDate() + 14);

  const result = await prisma.$transaction(async (tx) => {
    if (!mayCreateOrganization(userEmail, await lockAndCountOrganizations(tx))) {
      return 'forbidden' as const;
    }
    // Se cuenta con el candado tomado: dos altas simultáneas no pueden rebasar el límite.
    if ((await tx.organization.count({ where: { ownerId: userId } })) >= maxOwned) {
      return 'limit' as const;
    }

    const org = await tx.organization.create({
      data: {
        name: trimmedName,
        ownerId: userId,
        planType: OrganizationPlanType.BASIC,
        isTrial: true,
        trialEndsAt,
      },
    });

    await tx.organizationUser.create({
      data: {
        organizationId: org.id,
        userId,
        role: 'owner',
      },
    });

    return org;
  }, { maxWait: 10_000, timeout: 15_000 });

  if (result === 'limit') {
    return {
      success: false,
      error: 'Limit exceeded',
      message: `Tu plan (${ownerTier}) permite hasta ${maxOwned} organización(es). Actualiza el plan de una organización existente para crear más.`,
    };
  }
  if (result === 'forbidden') {
    return {
      success: false,
      error: 'Forbidden',
      message: 'Solo el administrador inicial del sistema puede crear organizaciones.',
    };
  }

  const organization = result;
  try {
    await seedOrganizationWelcomeData(organization.id);
  } catch (e) {
    console.error('[welcomeSeed] createOrganization:', e);
  }

  return {
    success: true,
    organization: {
      id: organization.id,
      name: organization.name,
      ownerId: organization.ownerId,
      planType: organization.planType,
      isTrial: organization.isTrial,
      trialEndsAt: organization.trialEndsAt,
    },
  };
}

/**
 * Returns all organizations the current user belongs to.
 */
export async function getOrganizationsForUser(
  userId: string
): Promise<Array<{
  id: string;
  name: string;
  ownerId: string;
  owner: { name: string | null; email: string };
  planType: string;
  isTrial: boolean;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  subscriptionStatus: string | null;
  onboardingCompleted: boolean;
  role: string;
  createdAt: Date | null;
  hasDemoSeedContent: boolean;
}>> {
  return runWithBypassOrganizationScope(() =>
    getOrganizationsForUserInner(userId)
  );
}

async function getOrganizationsForUserInner(
  userId: string
): Promise<Array<{
  id: string;
  name: string;
  ownerId: string;
  owner: { name: string | null; email: string };
  planType: string;
  isTrial: boolean;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  subscriptionStatus: string | null;
  onboardingCompleted: boolean;
  role: string;
  createdAt: Date | null;
  hasDemoSeedContent: boolean;
}>> {
  const memberships = await prisma.organizationUser.findMany({
    where: { userId },
    include: {
      organization: {
        include: { owner: true },
      },
    },
  });

  const rows = memberships.map((m) => ({
    id: m.organization.id,
    name: m.organization.name,
    ownerId: m.organization.ownerId,
    owner: {
      name: m.organization.owner.name,
      email: m.organization.owner.email,
    },
    planType: String(m.organization.planType),
    isTrial: m.organization.isTrial,
    trialEndsAt: m.organization.trialEndsAt,
    currentPeriodEnd: m.organization.currentPeriodEnd,
    subscriptionStatus: m.organization.subscriptionStatus,
    onboardingCompleted: m.organization.onboardingCompleted,
    role: m.role,
    createdAt: m.organization.createdAt,
    hasDemoSeedContent: false,
  }));

  return attachDemoSeedFlags(rows);
}

async function attachDemoSeedFlags<
  T extends { id: string; hasDemoSeedContent: boolean },
>(rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows;
  const orgIds = rows.map((r) => r.id);
  const seeded = await prisma.project.findMany({
    where: { organizationId: { in: orgIds }, isDemoSeed: true },
    select: { organizationId: true },
    distinct: ["organizationId"],
  });
  const seededSet = new Set(seeded.map((s) => s.organizationId));
  return rows.map((r) => ({
    ...r,
    hasDemoSeedContent: seededSet.has(r.id),
  }));
}
