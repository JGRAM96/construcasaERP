import { prisma } from "../db/prisma";
import { getOrganizationUsageScore, type UsageScoreLevel } from "./usageScore";
import type { OrganizationPlanContext } from "../plans/plan.service";

const DEDUPE_MS = 24 * 60 * 60 * 1000;
const MS_3D = 3 * 24 * 60 * 60 * 1000;
const MS_7D = 7 * 24 * 60 * 60 * 1000;

export const AUTOMATION_TYPES = {
  upgrade: "upgrade",
  urgency: "urgency",
  recovery: "recovery",
  engagement: "engagement",
} as const;

export type AutomationKey = (typeof AUTOMATION_TYPES)[keyof typeof AUTOMATION_TYPES];

export type AutomationEvaluation = {
  usageScore: UsageScoreLevel;
  /** Banner con mayor prioridad a mostrar en UI (una sola). */
  banner: AutomationKey | null;
  /** Días restantes de prueba (solo banner urgency). */
  trialDaysLeft: number | null;
};

function isPaidLike(subscriptionStatus: string | null | undefined): boolean {
  const s = (subscriptionStatus ?? "").trim().toLowerCase();
  return s === "active" || s === "trialing";
}

/**
 * `trialEndsAt - now` estrictamente menor a 3 días y aún no vencida.
 */
function trialExpiringWithin3Days(
  trialEndsAt: Date | null | undefined,
  now: Date
): { urgent: boolean; daysLeft: number | null } {
  if (!trialEndsAt) {
    return { urgent: false, daysLeft: null };
  }
  const msLeft = trialEndsAt.getTime() - now.getTime();
  if (msLeft <= 0) {
    return { urgent: false, daysLeft: null };
  }
  const daysLeft = Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
  if (msLeft < MS_3D) {
    return { urgent: true, daysLeft };
  }
  return { urgent: false, daysLeft: null };
}

async function recordAutomationEvent(
  organizationId: string,
  type: AutomationKey
): Promise<void> {
  const since = new Date(Date.now() - DEDUPE_MS);
  const recent = await prisma.automationEvent.findFirst({
    where: {
      organizationId,
      type,
      createdAt: { gte: since },
    },
    select: { id: true },
  });
  if (recent) {
    return;
  }
  await prisma.automationEvent.create({
    data: { organizationId, type },
  });
}

type EvaluateInput = {
  organizationId: string;
  planContext: OrganizationPlanContext;
};

/**
 * Evalúa segmentos y registra eventos (dedupe 24h). No bloquea acceso; solo señales y almacenamiento.
 */
export async function evaluateOrganization(
  input: EvaluateInput
): Promise<AutomationEvaluation> {
  const { organizationId, planContext } = input;
  const now = new Date();
  const sub = planContext.subscriptionStatus;
  const paid = isPaidLike(sub);
  const projectCount = planContext.usage.projectCount;
  const payrollCount = planContext.usage.payrollCount;
  const totalUsage = projectCount + payrollCount;

  const usageScore = await getOrganizationUsageScore(organizationId);
  const trialWindow = trialExpiringWithin3Days(planContext.trialEndsAt, now);

  const orgMeta = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { createdAt: true },
  });
  const orgAgeMs = orgMeta?.createdAt
    ? now.getTime() - orgMeta.createdAt.getTime()
    : 0;
  const isEstablishedOrg = orgAgeMs > MS_7D;

  const toRecord: Promise<void>[] = [];
  if (sub === "past_due") {
    toRecord.push(recordAutomationEvent(organizationId, AUTOMATION_TYPES.recovery));
  }
  if (trialWindow.urgent && !paid) {
    toRecord.push(recordAutomationEvent(organizationId, AUTOMATION_TYPES.urgency));
  }
  if (!paid && usageScore === "HIGH" && totalUsage > 0) {
    toRecord.push(recordAutomationEvent(organizationId, AUTOMATION_TYPES.upgrade));
  }
  if (paid && usageScore === "LOW" && totalUsage <= 2 && isEstablishedOrg) {
    toRecord.push(recordAutomationEvent(organizationId, AUTOMATION_TYPES.engagement));
  }
  await Promise.all(toRecord);

  let banner: AutomationKey | null = null;
  if (sub === "past_due") {
    banner = AUTOMATION_TYPES.recovery;
  } else if (trialWindow.urgent && !paid) {
    banner = AUTOMATION_TYPES.urgency;
  } else if (!paid && usageScore === "HIGH" && totalUsage > 0) {
    banner = AUTOMATION_TYPES.upgrade;
  } else if (paid && usageScore === "LOW" && totalUsage <= 2 && isEstablishedOrg) {
    banner = AUTOMATION_TYPES.engagement;
  }

  return {
    usageScore,
    banner,
    trialDaysLeft:
      banner === AUTOMATION_TYPES.urgency ? trialWindow.daysLeft : null,
  };
}
