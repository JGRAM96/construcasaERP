/**
 * Resident Alerts Utility
 * Rules for checkResidentAlerts:
 * - If last estimation > 30 days ago → "Estimación pendiente"
 * - If contract end date < 15 days away → "Contrato próximo a terminar"
 */

import { prisma } from '../../../core/db/prisma';

export type ResidentAlert = {
  id: string;
  message: string;
  type: 'warning' | 'info';
};

/**
 * Checks project for resident alerts based on estimations and contract end date.
 * Verifies project access via organizationId.
 */
export async function checkResidentAlerts(
  projectId: string,
  organizationId: string
): Promise<ResidentAlert[]> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true, endDate: true },
  });

  if (!project) return [];

  const alerts: ResidentAlert[] = [];

  // Rule: last estimation > 30 days ago
  const lastEstimation = await prisma.estimation.findFirst({
    where: { projectId },
    orderBy: { estimationDate: 'desc' },
    select: { estimationDate: true },
  });
  const lastEstimationDate = lastEstimation?.estimationDate ?? null;
  const now = Date.now();
  if (!lastEstimationDate) {
    alerts.push({
      id: 'estimation-pending',
      message: 'Estimación pendiente',
      type: 'warning',
    });
  } else {
    const daysSinceLastEstimation = (now - lastEstimationDate.getTime()) / (24 * 60 * 60 * 1000);
    if (daysSinceLastEstimation > 30) {
      alerts.push({
        id: 'estimation-pending',
        message: 'Estimación pendiente',
        type: 'warning',
      });
    }
  }

  // Rule: contract end date < 15 days away
  if (project.endDate) {
    const endTime = new Date(project.endDate).getTime();
    const daysUntilEnd = (endTime - now) / (24 * 60 * 60 * 1000);
    if (daysUntilEnd >= 0 && daysUntilEnd < 15) {
      alerts.push({
        id: 'contract-ending',
        message: 'Contrato próximo a terminar',
        type: 'info',
      });
    }
  }

  return alerts;
}
