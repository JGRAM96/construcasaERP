/**
 * Resident Dashboard Service
 * Returns resident-safe data only (no internal financial costs).
 */

import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { checkResidentAlerts } from '../estimations/alerts.util';
import { listEstimations } from '../estimations/estimations.service';
import { getWeather } from '../../../core/weather/weather.service';

function toNumber(d: Decimal | null | undefined): number {
  if (d == null) return 0;
  return typeof d === 'object' && 'toNumber' in d
    ? (d as Decimal).toNumber()
    : Number(d);
}

export interface ResidentSummary {
  project: {
    id: string;
    name: string;
    startDate: string | null;
    endDate: string | null;
    budgetAmount: number;
    latitude: number | null;
    longitude: number | null;
  };
  estimations: {
    list: Array<{
      id: string;
      amount: number;
      estimationDate: string;
      pdfUrl: string | null;
    }>;
    totalContractAmount: number;
    totalEstimated: number;
    remainingToBill: number;
  };
  alerts: Array<{ id: string; message: string; type: string }>;
  weather: {
    current: {
      temperature: number;
      description: string;
      rainProbability?: number;
    };
    forecast: Array<{
      date: string;
      min: number;
      max: number;
      rainProbability: number;
      description: string;
      icon: string;
    }>;
  } | null;
}

/**
 * Gets resident dashboard summary for a project.
 * Does NOT include internal financial cost data.
 * @param options.includeWeather - When false, skips OpenWeather (reduces cost / 401 noise on bulk or non-UI callers).
 */
export async function getResidentSummary(
  projectId: string,
  organizationId: string,
  options?: { includeWeather?: boolean }
): Promise<ResidentSummary | null> {
  const includeWeather = options?.includeWeather !== false;
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: {
      id: true,
      name: true,
      startDate: true,
      endDate: true,
      budgetAmount: true,
      latitude: true,
      longitude: true,
    },
  });

  if (!project) return null;

  const estimationsList = await listEstimations(projectId, organizationId);
  const list = estimationsList ?? [];
  const totalContractAmount = toNumber(project.budgetAmount);
  const totalEstimated = list.reduce((sum, e) => sum + e.amount, 0);
  const remainingToBill = Math.max(0, totalContractAmount - totalEstimated);

  const alerts = await checkResidentAlerts(projectId, organizationId);

  let weather = null;
  if (
    includeWeather &&
    project.latitude != null &&
    project.longitude != null
  ) {
    weather = await getWeather(project.latitude, project.longitude);
  }

  return {
    project: {
      id: project.id,
      name: project.name,
      startDate: project.startDate?.toISOString().split('T')[0] ?? null,
      endDate: project.endDate?.toISOString().split('T')[0] ?? null,
      budgetAmount: totalContractAmount,
      latitude: project.latitude ?? null,
      longitude: project.longitude ?? null,
    },
    estimations: {
      list,
      totalContractAmount,
      totalEstimated,
      remainingToBill,
    },
    alerts: alerts.map((a) => ({ id: a.id, message: a.message, type: a.type })),
    weather: weather
      ? {
          current: {
            temperature: weather.current.temperature,
            description: weather.current.description,
            rainProbability: weather.current.rainProbability ?? 0,
          },
          forecast: weather.forecast,
        }
      : null,
  };
}
