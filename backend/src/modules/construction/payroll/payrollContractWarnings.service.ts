/**
 * Advertencias de contrato antes de generar nómina (mismos trabajadores que la asistencia de la semana).
 * No bloquea la generación; solo informa.
 */

import { prisma } from '../../../core/db/prisma';
import { getAttendanceForProject } from '../attendance/attendance.service';
import { getPayrollWeekRange } from '../../../mappers/payroll.mapper';
import { verifyProjectAccess } from './payroll.service';

/** Contratos con PDF más antiguos que esto se marcan como "actualizar" (renovación sugerida). */
export const CONTRACT_STALE_DAYS = 365;

export type ContractWarningIssue = 'missing_contract' | 'expired_contract';

export type ContractWarningWorker = {
  workerId: string;
  workerName: string;
  issues: ContractWarningIssue[];
};

/**
 * Evalúa contratos laborales (tabla `contracts` con PDF o `worker_contracts` con PDF)
 * para cada trabajador asignado a la obra en la semana indicada.
 */
export async function getPayrollContractWarnings(
  projectId: string,
  organizationId: string,
  weekStart: string
): Promise<{
  workers: ContractWarningWorker[];
  issueCount: number;
  staleDays: number;
} | null> {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const range = getPayrollWeekRange(weekStart);
  if (!range) return null;

  const attendanceResult = await getAttendanceForProject(
    projectId,
    organizationId,
    weekStart
  );
  if (!attendanceResult) return null;

  const records = attendanceResult.records;
  if (records.length === 0) {
    return { workers: [], issueCount: 0, staleDays: CONTRACT_STALE_DAYS };
  }

  const workerIds = [...new Set(records.map((r) => r.workerId))];

  const contracts = await prisma.contract.findMany({
    where: {
      organizationId,
      projectId,
      workerId: { in: workerIds },
      pdfPath: { not: null },
    },
    select: { workerId: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  const latestContractByWorker = new Map<string, Date>();
  for (const c of contracts) {
    if (c.workerId && !latestContractByWorker.has(c.workerId)) {
      latestContractByWorker.set(c.workerId, c.createdAt);
    }
  }

  const wcRows = await prisma.workerContract.findMany({
    where: {
      projectId,
      workerId: { in: workerIds },
      pdfUrl: { not: null },
    },
    select: { workerId: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  const latestWcByWorker = new Map<string, Date>();
  for (const w of wcRows) {
    if (!latestWcByWorker.has(w.workerId)) {
      latestWcByWorker.set(w.workerId, w.createdAt);
    }
  }

  const now = Date.now();
  const staleMs = CONTRACT_STALE_DAYS * 24 * 60 * 60 * 1000;

  const workersOut: ContractWarningWorker[] = [];
  for (const wid of workerIds) {
    const rec = records.find((r) => r.workerId === wid);
    const workerName = rec?.worker?.name ?? wid;

    const cAt = latestContractByWorker.get(wid);
    const wcAt = latestWcByWorker.get(wid);
    let lastEvidence: Date | null = null;
    if (cAt && wcAt) lastEvidence = cAt > wcAt ? cAt : wcAt;
    else lastEvidence = cAt ?? wcAt ?? null;

    const issues: ContractWarningIssue[] = [];
    if (!lastEvidence) {
      issues.push('missing_contract');
    } else if (now - lastEvidence.getTime() > staleMs) {
      issues.push('expired_contract');
    }

    if (issues.length > 0) {
      workersOut.push({ workerId: wid, workerName, issues });
    }
  }

  return {
    workers: workersOut,
    issueCount: workersOut.length,
    staleDays: CONTRACT_STALE_DAYS,
  };
}
