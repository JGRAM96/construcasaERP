/**
 * Planes SaaS por organización: capacidad operativa (obras, trabajadores, usuarios, módulos).
 * Fuente de verdad del plan: `Organization.planType` + estado de suscripción Stripe
 * (`subscriptionStatus`, `currentPeriodEnd` en BD, actualizados por webhooks).
 * `trialEndsAt`: prueba 14 días sin tarjeta (pago vía Stripe aparte; acceso: `ensureActiveSubscription`).
 */

import { OrganizationPlanType } from '@prisma/client';
import { prisma } from '../db/prisma';
import { INTERNAL_MODE } from '../config/internalMode';

export type PlanDefinition = {
  maxProjects: number;
  maxWorkers: number;
  maxUsers: number;
  /** Cuántas organizaciones puede poseer un usuario (límite al crear org). */
  maxOwnedOrganizations: number;
  financialAccess: boolean;
  subcontractAccess: boolean;
  globalDashboard: boolean;
  contractGeneration: boolean;
  /** Alertas de obra / estimaciones (tablero). */
  alerts: boolean;
};

export const ORGANIZATION_PLAN_DEFINITIONS: Record<OrganizationPlanType, PlanDefinition> = {
  /** Arranque */
  [OrganizationPlanType.BASIC]: {
    maxProjects: 2,
    maxWorkers: 20,
    maxUsers: 2,
    maxOwnedOrganizations: 1,
    financialAccess: false,
    subcontractAccess: true,
    globalDashboard: false,
    contractGeneration: false,
    alerts: false,
  },
  /** Crecimiento */
  [OrganizationPlanType.PRO]: {
    maxProjects: 3,
    maxWorkers: 70,
    maxUsers: 4,
    maxOwnedOrganizations: 3,
    financialAccess: true,
    subcontractAccess: true,
    globalDashboard: true,
    contractGeneration: true,
    alerts: true,
  },
  /** Empresa */
  [OrganizationPlanType.ENTERPRISE]: {
    maxProjects: 10,
    maxWorkers: 200,
    maxUsers: 10,
    maxOwnedOrganizations: 999,
    financialAccess: true,
    subcontractAccess: true,
    globalDashboard: true,
    contractGeneration: true,
    alerts: true,
  },
};

const TIER_RANK: Record<OrganizationPlanType, number> = {
  [OrganizationPlanType.BASIC]: 1,
  [OrganizationPlanType.PRO]: 2,
  [OrganizationPlanType.ENTERPRISE]: 3,
};

export function tierRank(plan: OrganizationPlanType): number {
  return TIER_RANK[plan] ?? 1;
}

/**
 * Interpreta valores legacy (FREE/PLUS/PREMIUM) o el enum actual.
 */
export function parseOrganizationPlanType(
  raw: string | OrganizationPlanType | null | undefined
): OrganizationPlanType {
  if (raw == null) return OrganizationPlanType.BASIC;
  const s = String(raw).toUpperCase().trim();
  if (s === 'FREE' || s === 'BASIC') return OrganizationPlanType.BASIC;
  if (s === 'PLUS' || s === 'PRO') return OrganizationPlanType.PRO;
  if (s === 'PREMIUM' || s === 'ENTERPRISE') return OrganizationPlanType.ENTERPRISE;
  if (s === 'BASIC' || s === 'PRO' || s === 'ENTERPRISE') {
    return s as OrganizationPlanType;
  }
  return OrganizationPlanType.BASIC;
}

/** Modo interno: sin límites comerciales, todos los módulos disponibles. */
const INTERNAL_PLAN_DEFINITION: PlanDefinition = {
  maxProjects: 9999,
  maxWorkers: 99999,
  maxUsers: 9999,
  maxOwnedOrganizations: 1,
  financialAccess: true,
  subcontractAccess: true,
  globalDashboard: true,
  contractGeneration: true,
  alerts: true,
};

export function getPlanDefinition(plan: OrganizationPlanType): PlanDefinition {
  if (INTERNAL_MODE) return INTERNAL_PLAN_DEFINITION;
  return ORGANIZATION_PLAN_DEFINITIONS[plan] ?? ORGANIZATION_PLAN_DEFINITIONS[OrganizationPlanType.BASIC];
}

export type OrganizationPlanContext = {
  organizationId: string;
  /** Plan comercial (límites y flags de módulo). */
  planType: OrganizationPlanType;
  /** Igual que `planType` (compatibilidad API). */
  billingPlanType: OrganizationPlanType;
  definition: PlanDefinition;
  usage: {
    projectCount: number;
    /** Nóminas creadas en la org (a través de proyectos). */
    payrollCount: number;
    workerCount: number;
    /** Miembros actuales (OrganizationUser). */
    memberCount: number;
    /** Igual que `memberCount` (límite de usuarios del plan). */
    users: number;
  };
  /** Estado de suscripción Stripe (p. ej. active, trialing, past_due, canceled). */
  subscriptionStatus: string | null;
  /** Suscripción Stripe en BD; si existe, el acceso sigue solo `active`/`trialing` (no el trial local). */
  stripeSubscriptionId: string | null;
  /** Fin del periodo actual según Stripe (si aplica). */
  currentPeriodEnd: Date | null;
  /** Prueba 14 días sin suscripción Stripe en BD: `trialEndsAt` futuro → acceso (véase ensureActiveSubscription). */
  trialEndsAt: Date | null;
};

/**
 * Carga definición del plan y conteos según `planType` y campos de facturación Stripe en BD.
 */
export async function loadOrganizationPlanContext(
  organizationId: string
): Promise<OrganizationPlanContext | null> {
  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      planType: true,
      subscriptionStatus: true,
      stripeSubscriptionId: true,
      currentPeriodEnd: true,
      trialEndsAt: true,
    },
  });
  if (!org) return null;

  const billingPlanType = parseOrganizationPlanType(org.planType);
  const definition = getPlanDefinition(billingPlanType);

  const [projectCount, payrollCount, workerCount, userCount] = await Promise.all([
    prisma.project.count({ where: { organizationId } }),
    prisma.payroll.count({ where: { project: { organizationId } } }),
    prisma.worker.count({ where: { organizationId } }),
    prisma.organizationUser.count({ where: { organizationId } }),
  ]);

  return {
    organizationId,
    planType: billingPlanType,
    billingPlanType,
    definition,
    usage: {
      projectCount,
      payrollCount,
      workerCount,
      memberCount: userCount,
      users: userCount,
    },
    subscriptionStatus: org.subscriptionStatus ?? null,
    stripeSubscriptionId: org.stripeSubscriptionId ?? null,
    currentPeriodEnd: org.currentPeriodEnd ?? null,
    trialEndsAt: org.trialEndsAt ?? null,
  };
}

/**
 * Mayor nivel de plan entre las organizaciones que posee el usuario (para límite de orgs creadas).
 */
export async function getHighestPlanAmongOwnedOrganizations(
  userId: string
): Promise<OrganizationPlanType> {
  const owned = await prisma.organization.findMany({
    where: { ownerId: userId },
    select: { planType: true },
  });
  if (owned.length === 0) return OrganizationPlanType.BASIC;

  let best: OrganizationPlanType = OrganizationPlanType.BASIC;
  for (const o of owned) {
    const t = parseOrganizationPlanType(o.planType);
    if (tierRank(t) > tierRank(best)) best = t;
  }
  return best;
}

/**
 * @deprecated Lógica antigua por usuario/plan de contratos; mantener solo si algo externo lo importa.
 * Preferir `getPlanDefinition` + flags en `PlanDefinition`.
 */
export class PlanService {
  static getPlanDefinition(plan: OrganizationPlanType): PlanDefinition {
    return getPlanDefinition(plan);
  }
}
