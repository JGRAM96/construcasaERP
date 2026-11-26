/**
 * Fuente única de datos para variables de contrato laboral / obra.
 * Todo proviene de Prisma (sin literales de negocio en duro).
 */

import { Decimal } from '@prisma/client/runtime/library';
import type { PayrollStatus } from '@prisma/client';
import { prisma } from '../../core/db/prisma';
import { serializeMoney } from '../../core/money/serializeMoney';
import { formatDateToYMDLocal } from '../../mappers/payroll.mapper';

export type BuildContractVariablesParams = {
  workerId: string;
  projectId: string;
  organizationId: string;
};

/** Salario vigente: `Worker.weeklySalary` en BD; diario = semanal / 7 (misma regla que nómina). */
function weeklyAndDailyFromWorker(weeklySalary: Decimal | number): {
  weekly: number;
  daily: number;
} {
  const weekly = serializeMoney(weeklySalary as Decimal);
  const daily = new Decimal(weeklySalary).div(7);
  return { weekly, daily: Number(daily) };
}

export type ContractVariablesSnapshot = {
  worker: {
    id: string;
    name: string;
    position: string;
    rfc: string | null;
    curp: string | null;
    nss: string | null;
  };
  project: {
    id: string;
    name: string;
    clientName: string;
    location: string | null;
  };
  organization: {
    id: string;
    name: string;
  };
  salary: {
    /** Derivado de `Worker.weeklySalary` / 7 (no constante mágica en otro sitio). */
    daily: number;
    /** `Worker.weeklySalary`. */
    weekly: number;
  };
  /**
   * Última nómina del proyecto que incluye al trabajador (por `weekStart` más reciente).
   * Si no hay ítems de nómina aún, será `null`.
   */
  payroll: null | {
    id: string;
    weekStart: string;
    weekEnd: string;
    status: PayrollStatus;
    item: null | {
      id: string;
      daysWorked: number;
      amount: number;
      bonus: number;
      discount: number;
      infonavit: number;
      imss: number;
    };
  };
  dates: {
    /** Fecha de generación del snapshot (instante de ejecución; formato YYYY-MM-DD local). */
    today: string;
    /**
     * Mejor candidato para “inicio” contractual: `Project.startDate` o, si no existe,
     * fecha de asignación trabajador–obra (`WorkerProject.assignedAt`).
     */
    start: string | null;
    /** Fin de la semana de nómina más reciente que incluye al trabajador (sábado), o null. */
    end: string | null;
    projectStart: string | null;
    assignmentDate: string | null;
    payrollWeekStart: string | null;
  };
};

/**
 * Carga trabajador, obra y última nómina relevante desde la BD.
 * Valida pertenencia a la organización y (obligatorio) asignación trabajador–proyecto.
 */
export async function buildContractVariables(
  params: BuildContractVariablesParams
): Promise<ContractVariablesSnapshot> {
  const { workerId, projectId, organizationId } = params;

  const [worker, project, assignment] = await Promise.all([
    prisma.worker.findFirst({
      where: { id: workerId, organizationId },
      select: {
        id: true,
        name: true,
        position: true,
        weeklySalary: true,
        rfc: true,
        curp: true,
        nss: true,
      },
    }),
    prisma.project.findFirst({
      where: { id: projectId, organizationId },
      select: {
        id: true,
        name: true,
        clientName: true,
        location: true,
        startDate: true,
        organization: { select: { id: true, name: true } },
      },
    }),
    prisma.workerProject.findFirst({
      where: {
        workerId,
        projectId,
        worker: { organizationId },
        project: { organizationId },
      },
      select: { assignedAt: true },
    }),
  ]);

  if (!worker) {
    throw new Error('Trabajador no encontrado o no pertenece a la organización.');
  }
  if (!project) {
    throw new Error('Obra no encontrada o no pertenece a la organización.');
  }
  if (!assignment) {
    throw new Error('El trabajador no está asignado a esta obra.');
  }

  const { weekly, daily } = weeklyAndDailyFromWorker(worker.weeklySalary);

  const latestPayrollItem = await prisma.payrollItem.findFirst({
    where: {
      workerId,
      payroll: { projectId },
    },
    orderBy: {
      payroll: {
        weekStart: 'desc',
      },
    },
    include: {
      payroll: {
        select: {
          id: true,
          weekStart: true,
          weekEnd: true,
          status: true,
        },
      },
    },
  });

  const payrollRow = latestPayrollItem?.payroll ?? null;

  const payroll =
    payrollRow === null
      ? null
      : {
          id: payrollRow.id,
          weekStart: formatDateToYMDLocal(payrollRow.weekStart),
          weekEnd: formatDateToYMDLocal(payrollRow.weekEnd),
          status: payrollRow.status,
          item: latestPayrollItem
            ? {
                id: latestPayrollItem.id,
                daysWorked: latestPayrollItem.daysWorked,
                amount: serializeMoney(latestPayrollItem.amount as Decimal),
                bonus: serializeMoney(latestPayrollItem.bonus as Decimal),
                discount: serializeMoney(latestPayrollItem.discount as Decimal),
                infonavit: serializeMoney(latestPayrollItem.infonavit as Decimal),
                imss: serializeMoney(latestPayrollItem.imss as Decimal),
                notes: latestPayrollItem.notes ?? null,
              }
            : null,
        };

  const projectStart = project.startDate
    ? formatDateToYMDLocal(project.startDate)
    : null;
  const assignmentDate = formatDateToYMDLocal(assignment.assignedAt);
  const payrollWeekStart = payrollRow ? formatDateToYMDLocal(payrollRow.weekStart) : null;
  const payrollWeekEnd = payrollRow ? formatDateToYMDLocal(payrollRow.weekEnd) : null;

  const start = projectStart ?? assignmentDate;

  const now = new Date();

  return {
    worker: {
      id: worker.id,
      name: worker.name,
      position: worker.position,
      rfc: worker.rfc,
      curp: worker.curp,
      nss: worker.nss,
    },
    project: {
      id: project.id,
      name: project.name,
      clientName: project.clientName,
      location: project.location,
    },
    organization: {
      id: project.organization.id,
      name: project.organization.name,
    },
    salary: {
      daily,
      weekly,
    },
    payroll,
    dates: {
      today: formatDateToYMDLocal(now),
      start,
      end: payrollWeekEnd,
      projectStart,
      assignmentDate,
      payrollWeekStart,
    },
  };
}
