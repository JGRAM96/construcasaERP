/**
 * User Controller
 * Endpoints relacionados con el usuario y el plan de la organización activa
 */

import { Request, Response } from 'express';
import { evaluateOrganization } from '../../../core/automation/actionEngine';

/** GET /user/plan — plan de la organización activa (header), no UserPlan. */
export const getOrganizationPlan = async (req: Request, res: Response): Promise<void> => {
  const userId = req.user?.id;

  if (!userId) {
    res.status(401).json({ error: 'No autorizado', message: 'Usuario no autenticado' });
    return;
  }

  const ctx = req.organizationPlanContext;
  if (!ctx) {
    res.status(400).json({
      error: 'Validation error',
      message: 'Selecciona una organización (X-Organization-Id) para ver el plan.',
    });
    return;
  }

  const sub = (ctx.subscriptionStatus ?? "").trim().toLowerCase();
  const isPaidLikeSubscription =
    sub === "active" || sub === "trialing";
  const hasUsageActivity =
    ctx.usage.projectCount > 0 || ctx.usage.payrollCount > 0;

  const automation = await evaluateOrganization({
    organizationId: ctx.organizationId,
    planContext: ctx,
  });

  res.json({
    planType: String(ctx.planType),
    billingPlanType: String(ctx.billingPlanType),
    plan: String(ctx.planType),
    limits: ctx.definition,
    usage: {
      projects: ctx.usage.projectCount,
      payrolls: ctx.usage.payrollCount,
      workers: ctx.usage.workerCount,
      users: ctx.usage.users,
    },
    /** Presión UX: hay uso real pero la suscripción no está en active/trialing (Stripe). */
    softPaywallBanner: !isPaidLikeSubscription && hasUsageActivity,
    /** Señales de monetización (banners, segmentación; no bloquea). */
    automation: {
      usageScore: automation.usageScore,
      banner: automation.banner,
      trialDaysLeft: automation.trialDaysLeft,
    },
    /** Facturación y periodo: fuente de verdad Stripe (sincronizado en BD por webhooks). */
    billing: {
      subscriptionStatus: ctx.subscriptionStatus,
      currentPeriodEnd: ctx.currentPeriodEnd
        ? ctx.currentPeriodEnd.toISOString()
        : null,
    },
    /** Compatibilidad con clientes antiguos (límites por mes eliminados) */
    contractsUsed: null,
    contractsLimit: null,
  });
};

/** @deprecated Nombre histórico de ruta; preferir `getOrganizationPlan`. */
export const getUserPlan = getOrganizationPlan;
