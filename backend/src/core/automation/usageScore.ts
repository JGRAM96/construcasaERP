import { prisma } from "../db/prisma";

export type UsageScoreLevel = "LOW" | "MEDIUM" | "HIGH";

const MS_14D = 14 * 24 * 60 * 60 * 1000;

export type OrganizationUsageDetail = {
  usageScore: UsageScoreLevel;
  projectCount: number;
  payrollCount: number;
  /** Al menos un proyecto o una nómina. */
  hasActivity: boolean;
};

/**
 * Puntuación de adopción: proyectos, nóminas y actividad reciente (14 días).
 * Expone conteos para paneles (prioridades admin, etc.).
 */
export async function getOrganizationUsageDetail(
  org: { id: string } | string
): Promise<OrganizationUsageDetail> {
  const organizationId = typeof org === "string" ? org : org.id;
  const since = new Date(Date.now() - MS_14D);
  const [projectCount, payrollCount, recentProjects, recentPayrolls, recentContracts] =
    await Promise.all([
      prisma.project.count({ where: { organizationId } }),
      prisma.payroll.count({
        where: { project: { organizationId } },
      }),
      prisma.project.count({
        where: { organizationId, createdAt: { gte: since } },
      }),
      prisma.payroll.count({
        where: {
          project: { organizationId },
          createdAt: { gte: since },
        },
      }),
      prisma.contract.count({
        where: { organizationId, createdAt: { gte: since } },
      }),
    ]);
  const recentActivity =
    recentProjects > 0 || recentPayrolls > 0 || recentContracts > 0;

  const points =
    projectCount * 2 + payrollCount * 3 + (recentActivity ? 8 : 0);

  let usageScore: UsageScoreLevel;
  if (points >= 14) {
    usageScore = "HIGH";
  } else if (points >= 5) {
    usageScore = "MEDIUM";
  } else {
    usageScore = "LOW";
  }

  const hasActivity = projectCount > 0 || payrollCount > 0;

  return {
    usageScore,
    projectCount,
    payrollCount,
    hasActivity,
  };
}

/**
 * Puntuación de adopción: proyectos, nóminas y actividad reciente (14 días).
 */
export async function getOrganizationUsageScore(
  org: { id: string } | string
): Promise<UsageScoreLevel> {
  const d = await getOrganizationUsageDetail(org);
  return d.usageScore;
}
