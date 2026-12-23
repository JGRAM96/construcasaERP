/**
 * Datos de bienvenida para organizaciones nuevas (obra + trabajadores + asistencia + nómina).
 * Idempotente: si ya existe un proyecto con `isDemoSeed`, no hace nada.
 */

import { Decimal } from "@prisma/client/runtime/library";
import { INTERNAL_MODE } from "../../../core/config/internalMode";
import { prisma } from "../../../core/db/prisma";
import { runWithBypassOrganizationScope } from "../../../core/db/organizationContext";
import {
  formatDateToYMDLocal,
  getPayrollWeekRange,
} from "../../../mappers/payroll.mapper";
import { generatePayroll } from "../../construction/payroll/payroll.service";

function mondayWeekStartKey(reference = new Date()): string {
  const d = new Date(reference);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatDateToYMDLocal(d);
}

export async function seedOrganizationWelcomeData(
  organizationId: string
): Promise<void> {
  /** ERP interno: la empresa real empieza sin obra, trabajadores ni nómina de ejemplo. */
  if (INTERNAL_MODE) return;
  await runWithBypassOrganizationScope(async () => {
    const existing = await prisma.project.findFirst({
      where: { organizationId, isDemoSeed: true },
      select: { id: true },
    });
    if (existing) {
      return;
    }

    const weekStartStr = mondayWeekStartKey();
    const range = getPayrollWeekRange(weekStartStr);
    if (!range) {
      console.error("[welcomeSeed] semana inválida:", weekStartStr);
      return;
    }

    const project = await prisma.project.create({
      data: {
        organizationId,
        name: "Mi primera obra",
        clientName: "Cliente de ejemplo",
        location: null,
        budgetAmount: new Decimal("500000"),
        status: "active",
        isDemoSeed: true,
      },
    });

    const w1 = await prisma.worker.create({
      data: {
        organizationId,
        name: "Ejemplo — Oficial",
        position: "Oficial de primera",
        weeklySalary: new Decimal("3500"),
        isDemoSeed: true,
      },
    });
    const w2 = await prisma.worker.create({
      data: {
        organizationId,
        name: "Ejemplo — Ayudante",
        position: "Ayudante",
        weeklySalary: new Decimal("2800"),
        isDemoSeed: true,
      },
    });

    await prisma.workerProject.createMany({
      data: [
        { workerId: w1.id, projectId: project.id },
        { workerId: w2.id, projectId: project.id },
      ],
    });

    const attendanceData: Array<{
      workerId: string;
      projectId: string;
      organizationId: string;
      date: Date;
      present: boolean;
      isDemoSeed: boolean;
    }> = [];

    for (let i = 0; i < 6; i++) {
      const date = new Date(range.start);
      date.setDate(range.start.getDate() + i);
      for (const workerId of [w1.id, w2.id]) {
        attendanceData.push({
          workerId,
          projectId: project.id,
          organizationId,
          date,
          present: true,
          isDemoSeed: true,
        });
      }
    }

    await prisma.attendance.createMany({ data: attendanceData });

    const payrollResult = await generatePayroll(
      project.id,
      organizationId,
      weekStartStr,
      { force: true }
    );

    const payrollId =
      payrollResult &&
      typeof payrollResult === "object" &&
      "payrollId" in payrollResult &&
      typeof payrollResult.payrollId === "string"
        ? payrollResult.payrollId
        : null;

    if (payrollId) {
      await prisma.payroll.update({
        where: { id: payrollId },
        data: { isDemoSeed: true },
      });
    }
  });
}
