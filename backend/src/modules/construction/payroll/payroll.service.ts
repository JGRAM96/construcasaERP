/**
 * Payroll Service
 * La nómina (`payroll` + `payroll_items`) es la fuente de verdad de montos por obra/semana;
 * `totalAmount` y el `FinancialMovement` tipo payroll se alinean vía `payrollLedgerSync`.
 * Flujo: asistencia (días) → ítems con snapshots de salario/rate → total de nómina → ledger.
 * Usa regla 7.º día: 6 días laborados = 7 días pagados.
 */

import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { serializeMoney } from '../../../core/money/serializeMoney';
import { dataGuardLog } from '../dataGuardLog';
import { getAttendanceForProject } from '../attendance/attendance.service';
import {
  formatDateToYMDLocal,
  getPayrollWeekRange,
} from '../../../mappers/payroll.mapper';
import {
  assertPayrollLedgerMatchesInTx,
  syncPayrollFinancialMovementInTx,
} from './payrollLedgerSync';
import {
  assertFinancialMovementProjectScope,
  financialMovementKeysFromProject,
} from '../financialMovementProjectScope';
import { logAppError, logAppInfo } from '../../../core/logging/logger';

/**
 * Verifies the project exists and belongs to the organization.
 */
export async function verifyProjectAccess(
  projectId: string,
  organizationId: string
): Promise<boolean> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true },
  });
  return !!project;
}

/**
 * Mexican 7th day rule: if worker attends all 6 days (Mon-Sat), pay 7 days.
 */
function getPaidDays(daysWorked: number): number {
  if (daysWorked >= 6) return 7;
  return daysWorked;
}

/** Thrown when payroll would have no items or $0 total; client must confirm via force endpoint. */
export const EMPTY_PAYROLL_WARNING = 'EMPTY_PAYROLL_WARNING';

export type GeneratePayrollOptions = {
  /** When true, skips empty/zero validation (user already confirmed). */
  force?: boolean;
};

/**
 * Generates payroll for a project week.
 * 1. Load attendance via getAttendanceForProject
 * 2. For each worker: count daysWorked (mon-sat), apply 7th day rule
 * 3. Calculate amount = dailyRate * paidDays, where dailyRate = weeklySalary / 7
 * 4. Create Payroll + PayrollItems in transaction
 */
export async function generatePayroll(
  projectId: string,
  organizationId: string,
  weekStart: string,
  options?: GeneratePayrollOptions
) {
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

  const { weekEnd, records } = attendanceResult;

  const weekStartDate = range.start;
  const weekEndDate = range.end;

  const existing = await prisma.payroll.findUnique({
    where: {
      projectId_weekStart: { projectId, weekStart: weekStartDate },
    },
    select: {
      id: true,
      weekStart: true,
      weekEnd: true,
      totalAmount: true,
      createdAt: true,
      status: true,
    },
  });
  if (existing) {
    const full = await getPayrollById(existing.id, organizationId);
    if (!full) return null;
    return { ...full, created: false };
  }

  const workerIds = records.map((r) => r.workerId);
  const workers = await prisma.worker.findMany({
    where: { id: { in: workerIds }, organizationId },
    select: { id: true, name: true, weeklySalary: true },
  });
  const workerMap = new Map(workers.map((w) => [w.id, w]));

  const assignedRows = await prisma.workerProject.findMany({
    where: { projectId },
    select: { workerId: true },
  });
  const assignedWorkerIds = new Set(assignedRows.map((a) => a.workerId));

  const dayKeys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
  const items: Array<{
    workerId: string;
    daysWorked: number;
    paidDays: number;
    amount: Decimal;
  }> = [];

  let totalAmount = new Decimal(0);

  for (const record of records) {
    if (!assignedWorkerIds.has(record.workerId)) {
      dataGuardLog("payroll", {
        workerId: record.workerId,
        projectId,
        organizationId,
        valid: false,
        reason: "worker_not_in_project",
      });
      throw new Error(
        `DATA_GUARD: El trabajador no está asignado a la obra: ${record.workerId}`
      );
    }

    const worker = workerMap.get(record.workerId);
    if (!worker) {
      dataGuardLog("payroll", {
        workerId: record.workerId,
        projectId,
        organizationId,
        valid: false,
        reason: "worker_not_found_or_wrong_org",
      });
      throw new Error(
        `DATA_GUARD: Trabajador no encontrado en la organización: ${record.workerId}`
      );
    }

    if (worker.weeklySalary == null) {
      dataGuardLog("payroll", {
        workerId: record.workerId,
        projectId,
        organizationId,
        valid: false,
        reason: "weekly_salary_null",
      });
      throw new Error(
        `DATA_GUARD: weekly_salary es requerido: ${record.workerId}`
      );
    }

    const daysWorked = dayKeys.filter((d) => record[d]).length;
    const paidDays = getPaidDays(daysWorked);
    const weeklySalary = new Decimal(worker.weeklySalary);
    const dailyRate = weeklySalary.div(7);
    const amount = dailyRate.mul(paidDays);

    dataGuardLog("payroll", {
      workerId: record.workerId,
      projectId,
      organizationId,
      valid: true,
    });

    items.push({ workerId: record.workerId, daysWorked, paidDays, amount });
    totalAmount = totalAmount.add(amount);
  }

  const totalIsZero = totalAmount.isZero();
  if (!options?.force && (items.length === 0 || totalIsZero)) {
    throw new Error(EMPTY_PAYROLL_WARNING);
  }

  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true, organizationId: true },
  });
  if (!project) return null;
  const movementKeys = financialMovementKeysFromProject(project);

  const result = await prisma.$transaction(async (tx) => {
    await assertFinancialMovementProjectScope(tx, projectId, organizationId);

    const payroll = await tx.payroll.create({
      data: {
        projectId,
        weekStart: weekStartDate,
        weekEnd: weekEndDate,
        totalAmount,
        status: 'draft',
      },
      select: {
        id: true,
        weekStart: true,
        weekEnd: true,
        totalAmount: true,
        createdAt: true,
        status: true,
      },
    });

    const createdItems: Array<{
      workerId: string;
      daysWorked: number;
      paidDays: number;
      amount: Decimal;
    }> = [];

    for (const item of items) {
      const wk = workerMap.get(item.workerId);
      const snap = wk ? wk.weeklySalary : null;
      const weekDec = snap != null ? new Decimal(snap as Decimal | number) : null;
      const dailySnap = weekDec != null ? weekDec.div(7) : undefined;
      await tx.payrollItem.create({
        data: {
          payrollId: payroll.id,
          workerId: item.workerId,
          daysWorked: item.daysWorked,
          amount: item.amount,
          weeklySalarySnapshot: snap ?? undefined,
          dailyRateSnapshot: dailySnap,
          bonus: 0,
          discount: 0,
          infonavit: 0,
          imss: 0,
        },
      });
      createdItems.push({
        workerId: item.workerId,
        daysWorked: item.daysWorked,
        paidDays: item.paidDays,
        amount: item.amount,
      });
    }

    await tx.financialMovement.create({
      data: {
        ...movementKeys,
        type: 'payroll',
        referenceId: payroll.id,
        concept: `Nómina semana ${weekStart} - ${weekEnd}`,
        amount: payroll.totalAmount,
      },
    });

    await assertPayrollLedgerMatchesInTx(tx, payroll.id, movementKeys.organizationId);

    const enrichedItems = createdItems.map((item) => {
      const worker = workerMap.get(item.workerId);
      const weeklySalary = worker ? serializeMoney(worker.weeklySalary as Decimal | number | null) : 0;
      const dailyRate = weeklySalary / 7;
      return {
        workerId: item.workerId,
        worker: worker
          ? {
              id: worker.id,
              name: worker.name,
              weeklySalary: serializeMoney(worker.weeklySalary as Decimal | number | null),
            }
          : null,
        daysWorked: item.daysWorked,
        paidDays: item.paidDays,
        dailyRate,
        amount: serializeMoney(item.amount),
        notes: null,
      };
    });

    return {
      created: true,
      id: payroll.id,
      payrollId: payroll.id,
      weekStart: weekStart,
      weekEnd,
      totalAmount: serializeMoney(payroll.totalAmount),
      createdAt: payroll.createdAt,
      status: payroll.status,
      items: enrichedItems,
    };
  });

  return result;
}

/**
 * Lists all payrolls for the organization (across all projects).
 */
export async function listAllPayrollsForOrganization(organizationId: string) {
  const rows = await prisma.payroll.findMany({
    where: { project: { organizationId } },
    orderBy: { weekStart: 'desc' },
    select: {
      id: true,
      projectId: true,
      weekStart: true,
      weekEnd: true,
      totalAmount: true,
      status: true,
      createdAt: true,
      project: { select: { id: true, name: true } },
    },
  });
  return rows.map((r) => ({
    ...r,
    totalAmount: serializeMoney(r.totalAmount),
  }));
}

/**
 * Lists payrolls for a project.
 */
export async function listPayrollsForProject(
  projectId: string,
  organizationId: string
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const rows = await prisma.payroll.findMany({
    where: { projectId },
    orderBy: { weekStart: 'desc' },
    select: {
      id: true,
      weekStart: true,
      weekEnd: true,
      totalAmount: true,
      status: true,
      createdAt: true,
      _count: { select: { items: true } },
    },
  });
  return rows.map((r) => ({
    ...r,
    totalAmount: serializeMoney(r.totalAmount),
  }));
}

/**
 * Replaces a payroll: deletes it (and related records), then regenerates.
 */
export async function replacePayroll(
  projectId: string,
  payrollId: string,
  organizationId: string
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const payroll = await prisma.payroll.findFirst({
    where: {
      id: payrollId,
      projectId,
      project: { organizationId },
    },
    select: { id: true, weekStart: true, status: true },
  });
  if (!payroll) return null;

  if (payroll.status === 'closed') {
    return { error: 'No se puede reemplazar una nómina cerrada' };
  }

  const weekStartStr = formatDateToYMDLocal(payroll.weekStart);

  await prisma.$transaction(async (tx) => {
    await tx.financialMovement.deleteMany({
      where: {
        type: 'payroll',
        referenceId: payrollId,
        organizationId,
      },
    });
    await tx.payroll.delete({
      where: { id: payrollId },
    });
  });

  return generatePayroll(projectId, organizationId, weekStartStr, { force: true });
}

export interface UpdatePayrollItemInput {
  /**
   * Id del renglón en `payroll_items`. Puede omitirse si se envía `workerId`
   * (o si el id es obsoleto: el backend resuelve por `workerId` en la misma nómina).
   */
  payrollItemId?: string;
  /**
   * Trabajador asociado al renglón: permite resolver cuando `payrollItemId` no coincide
   * y es obligatorio para altas (trabajador asignado a la obra, sin renglón aún en esta nómina).
   */
  workerId?: string;
  daysWorked?: number;
  bonus?: number | string;
  discount?: number | string;
  infonavit?: number | string;
  imss?: number | string;
  /** Comentario por concepto (opcional). `null` borra el valor. */
  notes?: string | null;
  rfc?: string;
  curp?: string;
  nss?: string;
}

export type UpdatePayrollItemsOptions = {
  /**
   * Si es true, los campos rfc/curp/nss del payload actualizan al trabajador y se audita.
   * Si es false o ausente, esos campos se ignoran (sin mutar Worker).
   */
  overrideWorkerData?: boolean;
  /** Id del usuario autenticado (requerido si overrideWorkerData y hay datos legales). */
  changedBy?: string | null;
};

type LegalFieldKey = 'rfc' | 'curp' | 'nss';

function buildLegalPatch(
  input: UpdatePayrollItemInput,
  overrideWorkerData: boolean | undefined
): Partial<Record<LegalFieldKey, string | null>> | undefined {
  if (!overrideWorkerData) return undefined;
  const out: Partial<Record<LegalFieldKey, string | null>> = {};
  let any = false;
  for (const key of ['rfc', 'curp', 'nss'] as const) {
    if (input[key] !== undefined) {
      any = true;
      const raw = input[key] as string | undefined;
      out[key] =
        raw === undefined || raw === null
          ? null
          : String(raw).trim() === ''
            ? null
            : String(raw).trim();
    }
  }
  return any ? out : undefined;
}

type PayrollItemRowForCalc = {
  id: string;
  workerId: string;
  daysWorked: number;
  bonus: unknown;
  discount: unknown;
  infonavit: unknown;
  imss: unknown;
  weeklySalarySnapshot?: unknown;
  dailyRateSnapshot?: unknown;
  worker: { id: string; weeklySalary: unknown; rfc: string | null; curp: string | null; nss: string | null } | null;
};

type PreparedItemRow = {
  id: string;
  workerId: string;
  daysWorked: number;
  bonus: Decimal;
  discount: Decimal;
  infonavit: Decimal;
  imss: Decimal;
  amount: Decimal;
  /** Salario semanal efectivo (persistir en `weekly_salary_snapshot`). */
  weeklySalarySnapshot: Decimal;
  /** Rate diario = weekly/7 (persistir en `daily_rate_snapshot`). */
  dailyRateSnapshot: Decimal;
  /** Si está definido, se persiste (incluye `null` para borrar). */
  notes?: string | null;
  legalPatch?: Partial<Record<LegalFieldKey, string | null>>;
};

function buildPreparedItemRow(
  input: UpdatePayrollItemInput,
  row: PayrollItemRowForCalc,
  toDecimal: (v: number | string) => Decimal,
  overrideWorkerData: boolean | undefined,
  guardContext?: { projectId: string; organizationId: string }
): PreparedItemRow {
  if (!row.worker) {
    if (guardContext) {
      dataGuardLog("payroll", {
        workerId: row.workerId,
        projectId: guardContext.projectId,
        organizationId: guardContext.organizationId,
        valid: false,
        reason: "worker_not_loaded",
      });
    }
    throw new Error("DATA_GUARD: trabajador no cargado en renglón de nómina");
  }

  const effRaw =
    row.weeklySalarySnapshot != null && row.weeklySalarySnapshot !== undefined
      ? row.weeklySalarySnapshot
      : row.worker.weeklySalary;
  if (effRaw == null) {
    if (guardContext) {
      dataGuardLog("payroll", {
        workerId: row.workerId,
        projectId: guardContext.projectId,
        organizationId: guardContext.organizationId,
        valid: false,
        reason: "weekly_salary_and_snapshot_null",
      });
    }
    throw new Error(
      "DATA_GUARD: hace falta salario semanal o snapshot en el renglón de nómina"
    );
  }

  const daysWorked = input.daysWorked ?? row.daysWorked;
  const paidDays = getPaidDays(daysWorked);
  const weeklySalary = new Decimal(effRaw as number | string);
  const dailyRateSnapshot = weeklySalary.div(7);
  const baseAmount = dailyRateSnapshot.mul(paidDays);
  const bonus =
    input.bonus !== undefined
      ? toDecimal(input.bonus)
      : new Decimal((row.bonus as number | string | null | undefined) ?? 0);
  const discount =
    input.discount !== undefined
      ? toDecimal(input.discount)
      : new Decimal((row.discount as number | string | null | undefined) ?? 0);
  const infonavit =
    input.infonavit !== undefined
      ? toDecimal(input.infonavit)
      : new Decimal((row.infonavit as number | string | null | undefined) ?? 0);
  const imss =
    input.imss !== undefined
      ? toDecimal(input.imss)
      : new Decimal((row.imss as number | string | null | undefined) ?? 0);
  const rawAmount = baseAmount.add(bonus).sub(discount).sub(infonavit).sub(imss);
  const finalAmount = rawAmount.lessThan(0) ? new Decimal(0) : rawAmount;
  const legalPatch = buildLegalPatch(input, overrideWorkerData);
  const notesPatch =
    input.notes === undefined
      ? undefined
      : input.notes === null
        ? null
        : input.notes;
  return {
    id: row.id,
    workerId: row.workerId,
    daysWorked,
    bonus,
    discount,
    infonavit,
    imss,
    amount: finalAmount,
    weeklySalarySnapshot: weeklySalary,
    dailyRateSnapshot,
    ...(notesPatch !== undefined ? { notes: notesPatch } : {}),
    legalPatch,
  };
}

/**
 * Updates payroll items manually. Recalculates amount per item and Payroll.totalAmount.
 * Only allowed when payroll status is draft.
 *
 * RFC/CURP/NSS del trabajador solo se actualizan si `options.overrideWorkerData === true`
 * (y se registra auditoría en `WorkerAuditLog`). En caso contrario esos campos del payload se ignoran.
 */
export async function updatePayrollItems(
  payrollId: string,
  organizationId: string,
  items: UpdatePayrollItemInput[],
  options?: UpdatePayrollItemsOptions
) {
  const overrideWorkerData = options?.overrideWorkerData === true;
  const changedBy = options?.changedBy?.trim() || null;

  logAppInfo('payroll.updateItems', 'Payroll items update started', {
    payrollId,
    organizationId,
    itemsCount: items.length,
    overrideWorkerData,
    changedBy: changedBy ?? null,
  });

  const payroll = await prisma.payroll.findFirst({
    where: {
      id: payrollId,
      project: { organizationId },
    },
    include: {
      items: {
        include: {
          worker: { select: { id: true, weeklySalary: true, rfc: true, curp: true, nss: true } },
        },
      },
      project: { select: { id: true, organizationId: true } },
    },
  });
  if (!payroll) return null;

  if (payroll.status !== 'draft') {
    return { error: 'Solo se pueden editar items de nóminas en borrador' };
  }

  if (overrideWorkerData) {
    const anyLegal = items.some(
      (i) => i.rfc !== undefined || i.curp !== undefined || i.nss !== undefined
    );
    if (anyLegal && !changedBy) {
      return {
        error:
          'Se requiere usuario autenticado para sobrescribir datos legales del trabajador (RFC/CURP/NSS)',
      };
    }
  }

  const itemById = new Map(payroll.items.map((i) => [i.id, i]));
  const firstItemByWorker = new Map<string, (typeof payroll.items)[number]>();
  for (const it of payroll.items) {
    if (!firstItemByWorker.has(it.workerId)) {
      firstItemByWorker.set(it.workerId, it);
    }
  }
  const toDecimal = (v: number | string): Decimal =>
    new Decimal(typeof v === 'string' ? parseFloat(v) || 0 : v);

  const updateByItemId = new Map<string, { input: UpdatePayrollItemInput; row: PayrollItemRowForCalc }>();
  const createByWorkerId = new Map<string, UpdatePayrollItemInput>();
  /** RFC/CURP/NSS no vacíos del payload, por worker, para persistir en `workers` (sin tocar con vacíos). */
  const workerLegalFromPayload = new Map<
    string,
    { rfc?: string; curp?: string; nss?: string }
  >();

  const mergeWorkerLegalFromInput = (
    workerId: string,
    input: UpdatePayrollItemInput
  ) => {
    const prev = workerLegalFromPayload.get(workerId) ?? {};
    const next = { ...prev };
    for (const key of ['rfc', 'curp', 'nss'] as const) {
      if (input[key] === undefined) continue;
      const t = String(input[key] ?? '').trim();
      if (t !== '') {
        next[key] = t;
      }
    }
    if (Object.keys(next).length > 0) {
      workerLegalFromPayload.set(workerId, next);
    }
  };

  for (const input of items) {
    const pid = input.payrollItemId?.trim() ?? '';
    const wid = input.workerId?.trim() ?? '';
    if (!pid && !wid) {
      return {
        error:
          'Cada ítem debe incluir al menos un payrollItemId o workerId',
      };
    }
    let existing: (typeof payroll.items)[number] | undefined = pid
      ? itemById.get(pid)
      : undefined;
    if (!existing && wid) {
      existing = firstItemByWorker.get(wid);
    }
    if (!existing && wid) {
      mergeWorkerLegalFromInput(wid, input);
      createByWorkerId.set(wid, input);
      continue;
    }
    if (!existing) {
      return {
        error: `No se pudo vincular el renglón a la nómina (payrollItemId: '${pid || '—'}'${wid ? `, workerId: '${wid}'` : ''})`,
      };
    }
    const row: PayrollItemRowForCalc = {
      id: existing.id,
      workerId: existing.workerId,
      daysWorked: existing.daysWorked,
      bonus: existing.bonus,
      discount: existing.discount,
      infonavit: existing.infonavit,
      imss: existing.imss,
      weeklySalarySnapshot: existing.weeklySalarySnapshot,
      dailyRateSnapshot: existing.dailyRateSnapshot,
      worker: existing.worker,
    };
    createByWorkerId.delete(existing.workerId);
    mergeWorkerLegalFromInput(existing.workerId, input);
    updateByItemId.set(existing.id, { input, row });
  }

  const allOpWorkerIds = new Set<string>();
  for (const { row: r } of updateByItemId.values()) {
    allOpWorkerIds.add(r.workerId);
  }
  for (const w of createByWorkerId.keys()) {
    allOpWorkerIds.add(w);
  }
  if (allOpWorkerIds.size > 0) {
    const projectMemberships = await prisma.workerProject.findMany({
      where: {
        projectId: payroll.projectId,
        workerId: { in: [...allOpWorkerIds] },
      },
      select: { workerId: true },
    });
    const onProject = new Set(projectMemberships.map((m) => m.workerId));
    for (const wid of allOpWorkerIds) {
      if (!onProject.has(wid)) {
        dataGuardLog("payroll", {
          workerId: wid,
          projectId: payroll.projectId,
          organizationId,
          valid: false,
          reason: "worker_not_in_project",
        });
        return {
          error: `DATA_GUARD: El trabajador no está asignado a la obra: ${wid}`,
        };
      }
    }
  }

  const newWorkerIds = [...createByWorkerId.keys()];
  const workerByIdForCreate = new Map<
    string,
    { id: string; weeklySalary: unknown; rfc: string | null; curp: string | null; nss: string | null }
  >();
  if (newWorkerIds.length > 0) {
    const [memberships, workers] = await Promise.all([
      prisma.workerProject.findMany({
        where: { projectId: payroll.projectId, workerId: { in: newWorkerIds } },
        select: { workerId: true },
      }),
      prisma.worker.findMany({
        where: {
          id: { in: newWorkerIds },
          organizationId: payroll.project.organizationId,
        },
        select: { id: true, weeklySalary: true, rfc: true, curp: true, nss: true },
      }),
    ]);
    const allowed = new Set(memberships.map((m) => m.workerId));
    for (const w of workers) {
      workerByIdForCreate.set(w.id, w);
    }
    for (const wId of newWorkerIds) {
      if (!allowed.has(wId)) {
        return {
          error: `No se puede agregar renglón: el trabajador no está asignado a la obra (workerId: ${wId})`,
        };
      }
      if (!workerByIdForCreate.has(wId)) {
        return { error: `Trabajador no encontrado u organización incorrecta: ${wId}` };
      }
    }
  }

  const guardContext = {
    projectId: payroll.projectId,
    organizationId: payroll.project.organizationId,
  };

  const preparedUpdates: PreparedItemRow[] = [];
  for (const { input, row } of updateByItemId.values()) {
    preparedUpdates.push(
      buildPreparedItemRow(
        input,
        row,
        toDecimal,
        overrideWorkerData,
        guardContext
      )
    );
  }

  const preparedCreates: PreparedItemRow[] = [];
  for (const [wId, input] of createByWorkerId) {
    const w = workerByIdForCreate.get(wId);
    if (!w) {
      return { error: `Trabajador no encontrado: ${wId}` };
    }
    const synthetic: PayrollItemRowForCalc = {
      id: '',
      workerId: w.id,
      daysWorked: 0,
      bonus: 0,
      discount: 0,
      infonavit: 0,
      imss: 0,
      weeklySalarySnapshot: undefined,
      dailyRateSnapshot: undefined,
      worker: w,
    };
    if (input.daysWorked !== undefined) {
      synthetic.daysWorked = input.daysWorked;
    }
    preparedCreates.push(
      buildPreparedItemRow(
        input,
        synthetic,
        toDecimal,
        overrideWorkerData,
        guardContext
      )
    );
  }

  if (preparedUpdates.length === 0 && preparedCreates.length === 0) {
    const itemsCount = await prisma.payrollItem.count({ where: { payrollId } });
    logAppInfo('payroll.updateItems', 'No payroll item changes to persist', {
      payrollId,
      organizationId,
      itemsCount,
    });
    return getPayrollById(payrollId, organizationId);
  }

  let createdItemsCount = 0;
  let updatedItemsCount = 0;
  let legalWorkerUpdates = 0;
  let legalAuditLogs = 0;

  try {
    await prisma.$transaction(async (tx) => {
      for (const c of preparedCreates) {
        await tx.payrollItem.create({
          data: {
            payrollId,
            workerId: c.workerId,
            daysWorked: c.daysWorked,
            bonus: c.bonus,
            discount: c.discount,
            infonavit: c.infonavit,
            imss: c.imss,
            amount: c.amount,
            weeklySalarySnapshot: c.weeklySalarySnapshot,
            dailyRateSnapshot: c.dailyRateSnapshot,
            ...(c.notes !== undefined ? { notes: c.notes } : {}),
          },
        });
        createdItemsCount += 1;
      }

      for (const u of preparedUpdates) {
        await tx.payrollItem.updateMany({
          where: {
            id: u.id,
            payroll: {
              id: payrollId,
              project: { organizationId },
            },
          },
          data: {
            daysWorked: u.daysWorked,
            bonus: u.bonus,
            discount: u.discount,
            infonavit: u.infonavit,
            imss: u.imss,
            amount: u.amount,
            weeklySalarySnapshot: u.weeklySalarySnapshot,
            dailyRateSnapshot: u.dailyRateSnapshot,
            ...(u.notes !== undefined ? { notes: u.notes } : {}),
          },
        });
        updatedItemsCount += 1;
      }

      for (const [wId, legalData] of workerLegalFromPayload) {
        const updateData: { rfc?: string; curp?: string; nss?: string } = {};
        if (legalData.rfc && legalData.rfc.trim() !== '') {
          updateData.rfc = legalData.rfc.trim();
        }
        if (legalData.curp && legalData.curp.trim() !== '') {
          updateData.curp = legalData.curp.trim();
        }
        if (legalData.nss && legalData.nss.trim() !== '') {
          updateData.nss = legalData.nss.trim();
        }
        if (Object.keys(updateData).length > 0) {
          await tx.worker.updateMany({
            where: {
              id: wId,
              organizationId: payroll.project.organizationId,
            },
            data: updateData,
          });
          legalWorkerUpdates += 1;
        }
      }

    for (const u of [...preparedCreates, ...preparedUpdates]) {
      if (
        overrideWorkerData &&
        u.legalPatch &&
        Object.keys(u.legalPatch).length > 0 &&
        changedBy
      ) {
        const beforeRow = await tx.worker.findFirst({
          where: {
            id: u.workerId,
            organizationId: payroll.project.organizationId,
          },
          select: { rfc: true, curp: true, nss: true },
        });
        if (!beforeRow) continue;

        const before: Record<LegalFieldKey, string | null> = {
          rfc: beforeRow.rfc ?? null,
          curp: beforeRow.curp ?? null,
          nss: beforeRow.nss ?? null,
        };

        const data: Partial<Record<LegalFieldKey, string | null>> = {};
        for (const k of ['rfc', 'curp', 'nss'] as const) {
          if (u.legalPatch[k] !== undefined) {
            data[k] = u.legalPatch[k] ?? null;
          }
        }
        if (Object.keys(data).length === 0) continue;

        const after: Record<LegalFieldKey, string | null> = { ...before };
        for (const k of ['rfc', 'curp', 'nss'] as const) {
          if (data[k] !== undefined) {
            after[k] = data[k]!;
          }
        }

        const changedFieldNames: string[] = [];
        const oldVal: Record<string, string | null> = {};
        const newVal: Record<string, string | null> = {};
        for (const k of ['rfc', 'curp', 'nss'] as const) {
          if (data[k] === undefined) continue;
          const o = before[k];
          const n = after[k];
          if (o !== n) {
            changedFieldNames.push(k);
            oldVal[k] = o;
            newVal[k] = n;
          }
        }

        if (changedFieldNames.length > 0) {
          await tx.worker.updateMany({
            where: {
              id: u.workerId,
              organizationId: payroll.project.organizationId,
            },
            data,
          });
          await tx.workerAuditLog.create({
            data: {
              workerId: u.workerId,
              changedFields: changedFieldNames,
              oldValue: oldVal,
              newValue: newVal,
              changedBy,
            },
          });
          legalAuditLogs += 1;
        }
      }
    }

    const allItems = await tx.payrollItem.findMany({
      where: { payrollId },
      select: { amount: true },
    });
    const totalAmount = allItems.reduce(
      (sum, i) => sum.add(i.amount),
      new Decimal(0)
    );

    await tx.payroll.updateMany({
      where: {
        id: payrollId,
        project: { organizationId },
      },
      data: { totalAmount },
    });

    await syncPayrollFinancialMovementInTx(tx, {
      payrollId,
      projectId: payroll.projectId,
      organizationId,
      totalAmount,
      weekStart: payroll.weekStart,
      weekEnd: payroll.weekEnd,
    });
  });
  } catch (err) {
    logAppError('payroll.updateItems', err, {
      payrollId,
      organizationId,
      inputItemsCount: items.length,
      preparedCreates: preparedCreates.length,
      preparedUpdates: preparedUpdates.length,
    });
    throw err;
  }

  const itemsCount = await prisma.payrollItem.count({ where: { payrollId } });
  logAppInfo('payroll.updateItems', 'Payroll items update completed', {
    payrollId,
    organizationId,
    inputItemsCount: items.length,
    createdItemsCount,
    updatedItemsCount,
    legalWorkerUpdates,
    legalAuditLogs,
    itemsCount,
  });

  return getPayrollById(payrollId, organizationId);
}

/**
 * Cierra una nómina: solo transición draft → closed.
 * Si ya está cerrada, devuelve el mismo registro (idempotente).
 */
export async function closePayroll(
  payrollId: string,
  organizationId: string
) {
  return prisma.$transaction(async (tx) => {
    const payroll = await tx.payroll.findFirst({
      where: {
        id: payrollId,
        project: { organizationId },
      },
      select: {
        id: true,
        status: true,
        weekStart: true,
        weekEnd: true,
        totalAmount: true,
        createdAt: true,
      },
    });
    if (!payroll) return null;

    if (payroll.status === 'closed') {
      return {
        id: payroll.id,
        weekStart: payroll.weekStart,
        weekEnd: payroll.weekEnd,
        totalAmount: serializeMoney(payroll.totalAmount),
        status: payroll.status,
        createdAt: payroll.createdAt,
        alreadyClosed: true,
      };
    }

    await assertPayrollLedgerMatchesInTx(tx, payrollId, organizationId);

    const closeUp = await tx.payroll.updateMany({
      where: {
        id: payrollId,
        project: { organizationId },
      },
      data: { status: 'closed' },
    });
    if (closeUp.count !== 1) return null;
    const closed = await tx.payroll.findFirst({
      where: {
        id: payrollId,
        project: { organizationId },
      },
      select: {
        id: true,
        weekStart: true,
        weekEnd: true,
        totalAmount: true,
        status: true,
        createdAt: true,
      },
    });
    if (!closed) return null;
    return {
      ...closed,
      totalAmount: serializeMoney(closed.totalAmount),
      alreadyClosed: false,
    };
  });
}

/**
 * Gets a payroll by ID if it belongs to a project in the user's org.
 * Enriches items with dailyRate and paidDays for transparency.
 */
export async function getPayrollById(
  payrollId: string,
  organizationId: string
) {
  const payroll = await prisma.payroll.findFirst({
    where: {
      id: payrollId,
      project: { organizationId },
    },
    include: {
      project: { select: { id: true, name: true } },
      items: {
        include: {
          worker: {
            select: {
              id: true,
              name: true,
              position: true,
              weeklySalary: true,
              rfc: true,
              curp: true,
              nss: true,
              documents: {
                where: { documentType: { in: ['ine', 'nss', 'rfc'] } },
                select: { documentType: true, textValue: true, fileUrl: true },
              },
            },
          },
        },
      },
    },
  });
  if (!payroll) return null;

  const workerIds = [...new Set(payroll.items.map((i) => i.workerId))];
  const contractRows =
    workerIds.length === 0
      ? []
      : await prisma.contract.findMany({
          where: {
            organizationId,
            projectId: payroll.projectId,
            workerId: { in: workerIds },
            pdfPath: { not: null },
          },
          select: { workerId: true, pdfPath: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        });
  const contractPdfByWorker = new Map<string, string>();
  for (const row of contractRows) {
    if (row.workerId && row.pdfPath && !contractPdfByWorker.has(row.workerId)) {
      contractPdfByWorker.set(row.workerId, row.pdfPath);
    }
  }

  const enrichedItems = payroll.items.map((item) => {
    const paidDays = getPaidDays(item.daysWorked);
    const baseWeekly =
      item.weeklySalarySnapshot != null
        ? new Decimal(item.weeklySalarySnapshot)
        : new Decimal(item.worker?.weeklySalary ?? 0);
    const dailyRate =
      item.dailyRateSnapshot != null
        ? new Decimal(item.dailyRateSnapshot)
        : baseWeekly.div(7);
    const worker = item.worker
      ? {
          ...item.worker,
          weeklySalary: serializeMoney(item.worker.weeklySalary as Decimal | number | null),
          documents: (item.worker.documents ?? []).map((d) => ({
            type: d.documentType,
            url: d.fileUrl,
          })),
        }
      : null;
    return {
      id: item.id,
      payrollId: item.payrollId,
      workerId: item.workerId,
      daysWorked: item.daysWorked,
      amount: serializeMoney(item.amount),
      bonus: serializeMoney(item.bonus),
      discount: serializeMoney(item.discount),
      infonavit: serializeMoney(item.infonavit),
      imss: serializeMoney(item.imss),
      notes: item.notes ?? null,
      weeklySalarySnapshot:
        item.weeklySalarySnapshot != null
          ? serializeMoney(item.weeklySalarySnapshot as Decimal | number)
          : null,
      dailyRateSnapshot:
        item.dailyRateSnapshot != null
          ? serializeMoney(item.dailyRateSnapshot as Decimal | number)
          : null,
      worker,
      dailyRate: Number(dailyRate),
      paidDays,
      contractPdfPath: contractPdfByWorker.get(item.workerId) ?? null,
    };
  });

  const { items: _items, ...payrollRest } = payroll;
  return {
    ...payrollRest,
    totalAmount: serializeMoney(payroll.totalAmount),
    items: enrichedItems,
  };
}
