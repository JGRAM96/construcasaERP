import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../core/db/prisma";
import { runSystemRawQueryAsync } from "../../core/db/prismaRawQueryGuard";
import { getOrganizationUsageDetail } from "../../core/automation/usageScore";
import {
  getOrganizationPriorityScore,
  getRecommendedAction,
} from "./adminPriorityEngine";
import { mrrForPlan } from "./planPrices";
import { payrollQueue } from "../../core/jobs/inMemoryJobQueue";
import { runWithBypassOrganizationScope } from "../../core/db/organizationContext";

export async function getAdminMetrics(
  _req: Request,
  res: Response
): Promise<void> {
  const now = new Date();
  const [
    totalOrganizations,
    activeSubscriptions,
    pastDueSubscriptions,
    trialOrganizations,
  ] = await Promise.all([
    prisma.organization.count(),
    prisma.organization.count({
      where: { subscriptionStatus: "active" },
    }),
    prisma.organization.count({
      where: { subscriptionStatus: "past_due" },
    }),
    prisma.organization.count({
      where: { trialEndsAt: { gt: now } },
    }),
  ]);

  res.json({
    totalOrganizations,
    activeSubscriptions,
    pastDueSubscriptions,
    trialOrganizations,
  });
}

export async function getAdminOrganizations(
  _req: Request,
  res: Response
): Promise<void> {
  const rows = await prisma.organization.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      planType: true,
      subscriptionStatus: true,
      trialEndsAt: true,
      createdAt: true,
    },
  });

  res.json(
    rows.map((o) => ({
      id: o.id,
      name: o.name,
      planType: o.planType,
      subscriptionStatus: o.subscriptionStatus,
      trialEndsAt: o.trialEndsAt ? o.trialEndsAt.toISOString() : null,
      createdAt: o.createdAt ? o.createdAt.toISOString() : null,
    }))
  );
}

export async function getAdminStripeFailures(
  _req: Request,
  res: Response
): Promise<void> {
  const rows = await prisma.stripeWebhookEvent.findMany({
    where: { eventType: "invoice.payment_failed" },
    orderBy: { receivedAt: "desc" },
    take: 20,
    select: {
      eventType: true,
      receivedAt: true,
    },
  });

  res.json(
    rows.map((r) => ({
      eventType: r.eventType,
      receivedAt: r.receivedAt.toISOString(),
    }))
  );
}

export async function getAdminSystemErrors(
  _req: Request,
  res: Response
): Promise<void> {
  const rows = await prisma.userFeedback.findMany({
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      message: true,
      currentRoute: true,
      createdAt: true,
      userEmail: true,
    },
  });

  res.json(
    rows.map((r) => ({
      id: r.id,
      message: r.message,
      current_route: r.currentRoute,
      created_at: r.createdAt.toISOString(),
      user_email: r.userEmail,
    }))
  );
}

export async function getAdminRevenueRisk(
  _req: Request,
  res: Response
): Promise<void> {
  const rows = await prisma.organization.findMany({
    where: {
      stripeSubscriptionId: { not: null },
      NOT: {
        subscriptionStatus: { in: ["active", "trialing"] },
      },
    },
    take: 20,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      subscriptionStatus: true,
      currentPeriodEnd: true,
    },
  });

  res.json(
    rows.map((o) => ({
      id: o.id,
      name: o.name,
      subscriptionStatus: o.subscriptionStatus,
      currentPeriodEnd: o.currentPeriodEnd
        ? o.currentPeriodEnd.toISOString()
        : null,
    }))
  );
}

export async function getAdminMrr(_req: Request, res: Response): Promise<void> {
  const actives = await prisma.organization.findMany({
    where: { subscriptionStatus: "active" },
    select: { planType: true },
  });
  const mrr = actives.reduce((sum, o) => sum + mrrForPlan(o.planType), 0);
  res.json({
    mrr,
    activeSubscriptions: actives.length,
  });
}

export async function getAdminChurn(
  _req: Request,
  res: Response
): Promise<void> {
  const churnCount = await prisma.organization.count({
    where: {
      subscriptionStatus: { in: ["canceled", "unpaid", "past_due"] },
    },
  });
  res.json({ churnCount });
}

export async function getAdminConversion(
  _req: Request,
  res: Response
): Promise<void> {
  const now = new Date();
  const [total, paying, trial] = await Promise.all([
    prisma.organization.count(),
    prisma.organization.count({
      where: { subscriptionStatus: "active" },
    }),
    prisma.organization.count({
      where: { trialEndsAt: { gt: now } },
    }),
  ]);
  res.json({ total, paying, trial });
}

type UsageRiskRow = {
  id: string;
  name: string;
  subscriptionStatus: string | null;
  projectCount: bigint;
  payrollCount: bigint;
};

export async function getAdminUsageRisk(
  _req: Request,
  res: Response
): Promise<void> {
  const rows = await runSystemRawQueryAsync(() =>
    prisma.$queryRaw<UsageRiskRow[]>(Prisma.sql`
    SELECT o.id::text AS id,
           o.name,
           o.subscription_status AS "subscriptionStatus",
           (SELECT COUNT(*)::bigint FROM projects p WHERE p.organization_id = o.id) AS "projectCount",
           (SELECT COUNT(*)::bigint
            FROM payrolls pr
            INNER JOIN projects p ON p.id = pr.project_id
            WHERE p.organization_id = o.id) AS "payrollCount"
    FROM organizations o
    WHERE o.subscription_status IS DISTINCT FROM 'active'
      AND (
        EXISTS (SELECT 1 FROM projects p WHERE p.organization_id = o.id)
        OR EXISTS (
          SELECT 1 FROM payrolls pr
          INNER JOIN projects p ON p.id = pr.project_id
          WHERE p.organization_id = o.id
        )
      )
    ORDER BY o.name ASC
    LIMIT 100
  `)
  );

  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      projectCount: Number(r.projectCount),
      payrollCount: Number(r.payrollCount),
      subscriptionStatus: r.subscriptionStatus,
    }))
  );
}

export async function getAdminAutomationActivity(
  _req: Request,
  res: Response
): Promise<void> {
  const rows = await prisma.automationEvent.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    include: {
      organization: { select: { name: true } },
    },
  });

  res.json(
    rows.map((r) => ({
      id: r.id,
      organizationId: r.organizationId,
      organizationName: r.organization.name,
      action: r.type,
      date: r.createdAt.toISOString(),
    }))
  );
}

/** Último tipo de automatización por org (p. ej. para señales de conversión en admin). */
export async function getAdminConversionSignals(
  _req: Request,
  res: Response
): Promise<void> {
  const recent = await prisma.automationEvent.findMany({
    take: 2000,
    orderBy: { createdAt: "desc" },
    include: { organization: { select: { name: true } } },
  });
  const seen = new Set<string>();
  const out: {
    organizationId: string;
    organizationName: string;
    lastAutomationType: string;
  }[] = [];
  for (const e of recent) {
    if (seen.has(e.organizationId)) {
      continue;
    }
    seen.add(e.organizationId);
    out.push({
      organizationId: e.organizationId,
      organizationName: e.organization.name,
      lastAutomationType: e.type,
    });
  }
  res.json(out);
}

export type AdminPriorityRow = {
  id: string;
  name: string;
  score: number;
  reason: string;
  reasons: string[];
  recommendedAction: string;
  usageScore: string;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
};

/**
 * Top 10 organizaciones por puntuación de prioridad (ventas/CS).
 */
export async function getAdminPriorities(
  _req: Request,
  res: Response
): Promise<void> {
  const rows = await prisma.organization.findMany({
    take: 150,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      subscriptionStatus: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
    },
  });

  const now = new Date();
  const scored: AdminPriorityRow[] = await Promise.all(
    rows.map(async (o) => {
      const usage = await runWithBypassOrganizationScope(() =>
        getOrganizationUsageDetail(o.id)
      );
      const input = {
        usageScore: usage.usageScore,
        subscriptionStatus: o.subscriptionStatus,
        trialEndsAt: o.trialEndsAt,
        currentPeriodEnd: o.currentPeriodEnd,
        hasActivity: usage.hasActivity,
      };
      const { score, reasons } = getOrganizationPriorityScore(input, now);
      const recommendedAction = getRecommendedAction(input, now);
      return {
        id: o.id,
        name: o.name,
        score,
        reasons,
        reason: reasons.length > 0 ? reasons.join(" · ") : "—",
        recommendedAction,
        usageScore: usage.usageScore,
        subscriptionStatus: o.subscriptionStatus,
        trialEndsAt: o.trialEndsAt ? o.trialEndsAt.toISOString() : null,
        currentPeriodEnd: o.currentPeriodEnd
          ? o.currentPeriodEnd.toISOString()
          : null,
      };
    })
  );

  scored.sort((a, b) => b.score - a.score);
  res.json(scored.slice(0, 10));
}

export async function getAdminOperations(
  req: Request,
  res: Response
): Promise<void> {
  const rawDays = Number(req.query.days ?? "1");
  const windowDays =
    Number.isFinite(rawDays) && rawDays > 0
      ? Math.min(Math.max(Math.floor(rawDays), 1), 30)
      : 1;
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  const [
    recentFeedback,
    feedbackWindowCount,
    recentDemoRequests,
    demoRequestsWindowCount,
    payrollMetrics,
  ] = await Promise.all([
    prisma.userFeedback.findMany({
      take: 10,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        userEmail: true,
        currentRoute: true,
        message: true,
        createdAt: true,
      },
    }),
    prisma.userFeedback.count({ where: { createdAt: { gte: since } } }),
    prisma.demoRequest.findMany({
      take: 10,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        message: true,
        createdAt: true,
      },
    }),
    prisma.demoRequest.count({ where: { createdAt: { gte: since } } }),
    prisma.payrollProcessingMetric.findMany({
      take: 20,
      orderBy: { createdAt: "desc" },
      where: { createdAt: { gte: since } },
      select: {
        id: true,
        payrollId: true,
        organizationId: true,
        employeesCount: true,
        combinedTimeMs: true,
        backgroundTimeMs: true,
        totalTimeMs: true,
        createdAt: true,
      },
    }),
  ]);

  const avgPayrollPdfMs =
    payrollMetrics.length > 0
      ? Math.round(
          payrollMetrics.reduce((sum, row) => sum + row.totalTimeMs, 0) /
            payrollMetrics.length
        )
      : 0;

  res.json({
    generatedAt: new Date().toISOString(),
    windowDays,
    queue: payrollQueue.getStatus(),
    feedback: {
      windowCount: feedbackWindowCount,
      recent: recentFeedback.map((row) => {
        const [message, technicalContext] = row.message.split(
          "\n\n--- CONTEXTO TECNICO ---\n"
        );
        return {
          id: row.id,
          userEmail: row.userEmail,
          currentRoute: row.currentRoute,
          message: message.length > 500 ? `${message.slice(0, 500)}...` : message,
          hasTechnicalContext: Boolean(technicalContext),
          technicalContextPreview: technicalContext
            ? technicalContext.slice(0, 2000)
            : null,
          createdAt: row.createdAt.toISOString(),
        };
      }),
    },
    demoRequests: {
      windowCount: demoRequestsWindowCount,
      recent: recentDemoRequests.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        hasPhone: Boolean(row.phone),
        hasMessage: Boolean(row.message),
        createdAt: row.createdAt.toISOString(),
      })),
    },
    payrollPdf: {
      samples: payrollMetrics.length,
      avgTotalMs: avgPayrollPdfMs,
      slowCount: payrollMetrics.filter((row) => row.totalTimeMs >= 10_000).length,
      recent: payrollMetrics.map((row) => ({
        id: row.id,
        payrollId: row.payrollId,
        organizationId: row.organizationId,
        employeesCount: row.employeesCount,
        combinedTimeMs: row.combinedTimeMs,
        backgroundTimeMs: row.backgroundTimeMs,
        totalTimeMs: row.totalTimeMs,
        createdAt: row.createdAt.toISOString(),
      })),
    },
    readiness: {
      rateLimiting: process.env.RATE_LIMIT_DISABLED === "true" ? "disabled" : "enabled",
      rbacEnforce: process.env.RBAC_ENFORCE ?? null,
      rbacLogOnly: process.env.RBAC_LOG_ONLY ?? null,
      playwrightBrowsersPath: process.env.PLAYWRIGHT_BROWSERS_PATH ?? null,
      payrollQueueConcurrency: process.env.PAYROLL_QUEUE_CONCURRENCY ?? "1",
      payrollQueueMaxPending: process.env.PAYROLL_QUEUE_MAX_PENDING ?? "25",
      maxCombinedPdfJobs: process.env.MAX_COMBINED_PDF_JOBS ?? "20",
    },
  });
}
