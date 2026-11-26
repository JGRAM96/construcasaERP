/**
 * Asistencia por (trabajador, obra, org, fecha). Sin deducción implícita de proyecto:
 * el alcance viene de la ruta y se persiste en cada fila.
 * Flujo documentado: attendance → sync nómina (`attendancePayrollSync`) → total payroll → ledger.
 */

import { prisma } from '../../../core/db/prisma';
import { isAccountAdminRole } from '../../../core/organizations/accountRole';
import { dataGuardLog } from '../dataGuardLog';
import { syncPayrollItemsFromAttendanceData } from '../payroll/attendancePayrollSync.service';

export interface AttendanceRecordInput {
  workerId: string;
  mon: boolean;
  tue: boolean;
  wed: boolean;
  thu: boolean;
  fri: boolean;
  sat: boolean;
}

export interface PutAttendanceInput {
  weekStart: string;
  records: AttendanceRecordInput[];
}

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
 * Valida alcance por rol para asistencia:
 * - owner/admin: cualquier obra de su organización.
 * - residente: solo obras donde es residente responsable.
 */
export async function verifyAttendanceScopeForUser(
  projectId: string,
  organizationId: string,
  actorUserId: string,
  role: string | null | undefined
): Promise<boolean> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true, residentUserId: true },
  });
  if (!project) return false;
  if (isAccountAdminRole(role)) return true;
  const normalizedRole = (role ?? '').trim().toLowerCase();
  if (normalizedRole === 'compras') {
    return true;
  }
  if (normalizedRole === 'residente') {
    return project.residentUserId === actorUserId;
  }
  return false;
}

/**
 * Parses weekStart (YYYY-MM-DD) and returns dates for Mon–Sat (local time).
 * Uses T12:00:00 to avoid UTC midnight shifting the date in western timezones.
 */
function getWeekDates(weekStart: string): Date[] {
  const start = new Date(weekStart + 'T12:00:00');
  if (isNaN(start.getTime())) return [];
  const dates: Date[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    d.setHours(0, 0, 0, 0);
    dates.push(d);
  }
  return dates;
}

/** Local date key (YYYY-MM-DD) for Mexico timezone. Use getFullYear/getDate, not UTC. */
function toDateKeyLocal(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Date key for Prisma date column values (stored as UTC midnight). */
function toDateKeyFromDb(d: Date): string {
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Lists attendance for a project in a given week.
 * Returns all workers assigned to the project (via WorkerProject), with their
 * attendance for the week. Workers with no attendance records appear with all days false.
 */
export async function getAttendanceForProject(
  projectId: string,
  organizationId: string,
  weekStart: string
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const dates = getWeekDates(weekStart);
  if (dates.length === 0) return null;

  const startOfWeek = dates[0];
  const endOfWeek = dates[dates.length - 1];

  // 1. Get ALL workers assigned to the project (via WorkerProject)
  const assignedWorkers = await prisma.worker.findMany({
    where: {
      organizationId,
      assignments: {
        some: { projectId },
      },
    },
    select: {
      id: true,
      name: true,
      position: true,
    },
    orderBy: { name: 'asc' },
  });

  // 2. Solo filas de esta obra y organización (trazabilidad multi-tenant explícita)
  const attendances = await prisma.attendance.findMany({
    where: {
      projectId,
      organizationId,
      workerId: { in: assignedWorkers.map((w) => w.id) },
      date: {
        gte: startOfWeek,
        lte: endOfWeek,
      },
    },
    orderBy: [{ workerId: 'asc' }, { date: 'asc' }],
  });

  const dayKeys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
  const dateToDay = new Map(
    dates.map((d, i) => [toDateKeyLocal(d), dayKeys[i]])
  );

  // 3. Build records: all assigned workers, with attendance or defaults
  const byWorker = new Map<
    string,
    {
      workerId: string;
      worker?: { id: string; name: string; position: string };
      projectId: string;
      organizationId: string;
      mon: boolean;
      tue: boolean;
      wed: boolean;
      thu: boolean;
      fri: boolean;
      sat: boolean;
    }
  >();

  // Initialize all assigned workers with defaults
  for (const w of assignedWorkers) {
    byWorker.set(w.id, {
      workerId: w.id,
      worker: w,
      projectId,
      organizationId,
      mon: false,
      tue: false,
      wed: false,
      thu: false,
      fri: false,
      sat: false,
    });
  }

  // Fill in attendance data
  for (const a of attendances) {
    const day = dateToDay.get(toDateKeyFromDb(a.date));
    if (!day) continue;

    const rec = byWorker.get(a.workerId);
    if (rec) {
      rec[day] = a.present;
    }
  }

  const weekEnd = toDateKeyLocal(dates[5]);

  return {
    weekStart,
    weekEnd,
    records: Array.from(byWorker.values()),
  };
}

/**
 * Saves attendance records for a week.
 * Converts records with mon-sat booleans into individual Attendance rows.
 */
export async function saveAttendance(
  projectId: string,
  organizationId: string,
  input: PutAttendanceInput
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const dates = getWeekDates(input.weekStart);
  if (dates.length === 0) return null;

  const dayKeys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

  await prisma.$transaction(async (tx) => {
    for (const record of input.records) {
      const worker = await tx.worker.findFirst({
        where: { id: record.workerId, organizationId },
        select: { id: true },
      });
      if (!worker) {
        dataGuardLog("attendance", {
          workerId: record.workerId,
          projectId,
          organizationId,
          valid: false,
          reason: "worker_not_in_organization",
        });
        throw new Error(
          `DATA_GUARD: El trabajador no pertenece a la organización o no existe: ${record.workerId}`
        );
      }

      const assignment = await tx.workerProject.findFirst({
        where: {
          workerId: record.workerId,
          projectId,
        },
        select: { workerId: true },
      });
      if (!assignment) {
        dataGuardLog("attendance", {
          workerId: record.workerId,
          projectId,
          organizationId,
          valid: false,
          reason: "worker_not_in_project",
        });
        throw new Error(
          `DATA_GUARD: El trabajador no está asignado a este proyecto: ${record.workerId}`
        );
      }

      dataGuardLog("attendance", {
        workerId: record.workerId,
        projectId,
        organizationId,
        valid: true,
      });

      for (let i = 0; i < 6; i++) {
        const present = record[dayKeys[i]];
        const date = dates[i];
        await tx.attendance.upsert({
          where: {
            workerId_projectId_date: {
              workerId: record.workerId,
              projectId,
              date,
            },
          },
          create: {
            workerId: record.workerId,
            date,
            present,
            projectId,
            organizationId,
          },
          update: {
            present,
            projectId,
            organizationId,
          },
        });
      }
    }
  });

  const after = await getAttendanceForProject(
    projectId,
    organizationId,
    input.weekStart
  );
  if (!after) {
    return null;
  }
  try {
    await syncPayrollItemsFromAttendanceData(
      projectId,
      organizationId,
      input.weekStart,
      after.records
    );
  } catch (e) {
    console.error(
      '[Attendance] No se pudo sincronizar nómina con asistencia:',
      e
    );
    throw e;
  }
  return after;
}
