/**
 * Sincroniza días y montos de payroll_items desde asistencia ya acotada a obra+org.
 * Orden lógico: días trabajados → ítems (snapshots de rate) → total nómina → movimiento ledger.
 */

import { Decimal } from '@prisma/client/runtime/library';
import { getPayrollWeekRange } from '../../../mappers/payroll.mapper';
import { dataGuardLog } from '../dataGuardLog';
import { syncPayrollFinancialMovementInTx } from './payrollLedgerSync';
import { prisma } from '../../../core/db/prisma';

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export type AttendanceRecordLike = {
  workerId: string;
  projectId: string;
  organizationId: string;
  mon: boolean;
  tue: boolean;
  wed: boolean;
  thu: boolean;
  fri: boolean;
  sat: boolean;
};

function getPaidDays(daysWorked: number): number {
  if (daysWorked >= 6) return 7;
  return daysWorked;
}

/**
 * @param records Misma forma que `getAttendanceForProject(...).records` (un renglón por trabajador asignado).
 */
export async function syncPayrollItemsFromAttendanceData(
  projectId: string,
  organizationId: string,
  weekStart: string,
  records: AttendanceRecordLike[]
): Promise<
  { ok: true; updatedItems: number } | { ok: false; reason: string }
> {
  const range = getPayrollWeekRange(weekStart);
  if (!range) {
    return { ok: false, reason: 'week_start_inválido' };
  }

  const payroll = await prisma.payroll.findFirst({
    where: {
      projectId,
      weekStart: range.start,
      project: { organizationId },
    },
    select: {
      id: true,
      status: true,
      projectId: true,
      weekStart: true,
      weekEnd: true,
    },
  });

  if (!payroll) {
    return { ok: false, reason: 'no_hay_nómina_para_esa_semana' };
  }

  if (payroll.status !== 'draft') {
    return { ok: false, reason: 'nómina_no_es_borrador' };
  }

  const payrollId = payroll.id;
  const toDecimal = (v: unknown) => {
    if (v == null) return new Decimal(0);
    if (v instanceof Decimal) return v;
    if (typeof v === 'string' || typeof v === 'number') return new Decimal(v);
    return new Decimal((v as { toString: () => string }).toString());
  };

  let updatedItems = 0;

  await prisma.$transaction(async (tx) => {
    for (const record of records) {
      if (payroll.status !== "draft") {
        dataGuardLog("payroll", {
          workerId: record.workerId,
          projectId,
          organizationId,
          payrollId,
          valid: false,
          reason: "payroll_not_draft",
        });
        continue;
      }

      if (payroll.projectId !== projectId) {
        dataGuardLog("payroll", {
          workerId: record.workerId,
          projectId,
          organizationId,
          payrollId,
          valid: false,
          reason: "payroll_project_mismatch",
        });
        continue;
      }

      if (record.projectId !== projectId || record.organizationId !== organizationId) {
        dataGuardLog("payroll", {
          workerId: record.workerId,
          projectId,
          organizationId,
          payrollId,
          valid: false,
          reason: "attendance_scope_mismatch",
        });
        continue;
      }

      const daysWorked = DAY_KEYS.filter((d) => record[d]).length;

      const item = await tx.payrollItem.findFirst({
        where: { payrollId, workerId: record.workerId },
        include: {
          worker: { select: { weeklySalary: true } },
        },
      });
      if (!item) {
        continue;
      }

      const effectiveWeeklySource =
        item.weeklySalarySnapshot != null
          ? item.weeklySalarySnapshot
          : item.worker?.weeklySalary;
      if (effectiveWeeklySource == null) {
        dataGuardLog("payroll", {
          workerId: record.workerId,
          projectId,
          organizationId,
          payrollId,
          valid: false,
          reason: "weekly_salary_null",
        });
        continue;
      }

      dataGuardLog("payroll", {
        workerId: record.workerId,
        projectId,
        organizationId,
        payrollId,
        valid: true,
      });

      const paidDays = getPaidDays(daysWorked);
      const weeklySalary = toDecimal(effectiveWeeklySource);
      const dailyRate = weeklySalary.div(7);
      const baseAmount = dailyRate.mul(paidDays);

      const bonus = toDecimal(item.bonus);
      const discount = toDecimal(item.discount);
      const infonavit = toDecimal(item.infonavit);
      const imss = toDecimal(item.imss);
      const raw = baseAmount.add(bonus).sub(discount).sub(infonavit).sub(imss);
      const finalAmount = raw.lessThan(0) ? new Decimal(0) : raw;

      await tx.payrollItem.update({
        where: { id: item.id },
        data: {
          daysWorked,
          amount: finalAmount,
          weeklySalarySnapshot: weeklySalary,
          dailyRateSnapshot: dailyRate,
        },
      });
      updatedItems += 1;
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
      where: { id: payrollId, project: { organizationId } },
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

  return { ok: true, updatedItems };
}
