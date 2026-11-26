/**
 * Datos y cálculos 100 % locales para la ruta /demo.
 * No usar apiClient ni endpoints.
 */

/** Lunes de la semana demo (ISO fecha local representada como string YYYY-MM-DD). */
export const DEMO_WEEK_START = "2026-04-27";

/** Días laborales típicos en obra demo (lun–sáb); el salario semanal se prorratea sobre estos días. */
export const DEMO_WORK_DAYS_PER_WEEK = 6;

export type DemoProject = {
  id: string;
  name: string;
  clientName: string;
  location: string;
  budgetAmount: number;
  status: "active" | "paused" | "completed";
  startDate: string;
  endDate: string | null;
};

export type DemoWorker = {
  id: string;
  fullName: string;
  role: string;
  /** Salario semanal en MXN (demo). */
  weeklySalary: number;
};

export type DemoAttendanceEntry = {
  workerId: string;
  /** YYYY-MM-DD, debe pertenecer a {@link DEMO_WEEK_DATES}. */
  date: string;
  present: boolean;
};

export const demoProject: DemoProject = {
  id: "demo-project-valle-norte-b",
  name: "Residencial Valle Norte — Torre B",
  clientName: "Constructora del Centro SA de CV",
  location: "Naucalpan de Juárez, Estado de México",
  budgetAmount: 4_850_000,
  status: "active",
  startDate: "2026-01-15",
  /** Fecha objetivo para calcular duración en gráficos demo (admin). */
  endDate: "2026-12-15",
};

/** 4 oficiales, 4 ayudantes (peones), 1 residente de obra. Salarios semanales según demo. */
export const demoWorkers: DemoWorker[] = [
  // Oficiales albañil — $3,800 / semana
  {
    id: "demo-of1",
    fullName: "Juan Carlos Méndez Rivas",
    role: "Oficial albañil",
    weeklySalary: 3_800,
  },
  {
    id: "demo-of2",
    fullName: "Miguel Ángel Ríos Vega",
    role: "Oficial albañil",
    weeklySalary: 3_800,
  },
  {
    id: "demo-of3",
    fullName: "Sergio Alberto Luna Morales",
    role: "Oficial albañil",
    weeklySalary: 3_800,
  },
  {
    id: "demo-of4",
    fullName: "Fernando Javier Ortiz Camacho",
    role: "Oficial albañil",
    weeklySalary: 3_800,
  },
  // Ayudantes — $2,800 / semana
  {
    id: "demo-ay1",
    fullName: "Luis Fernando Hernández",
    role: "Ayudante de albañil",
    weeklySalary: 2_800,
  },
  {
    id: "demo-ay2",
    fullName: "Jorge Alberto Castillo",
    role: "Ayudante de albañil",
    weeklySalary: 2_800,
  },
  {
    id: "demo-ay3",
    fullName: "Edgar Iván Morales",
    role: "Ayudante de albañil",
    weeklySalary: 2_800,
  },
  {
    id: "demo-ay4",
    fullName: "Daniel Hernández Ruiz",
    role: "Ayudante de albañil",
    weeklySalary: 2_800,
  },
  // Residente — $4,500 / semana
  {
    id: "demo-res1",
    fullName: "Ricardo Manuel Saldaña",
    role: "Residente de obra",
    weeklySalary: 4_500,
  },
];

/** Los 7 días calendario de la semana que inicia en DEMO_WEEK_START (lun → dom). */
export const DEMO_WEEK_DATES: string[] = buildWeekDatesIso(DEMO_WEEK_START);

/** Días laborados típicos en obra (lun–sáb): los primeros 6 días de la semana demo. */
const DEMO_WORK_DATES = DEMO_WEEK_DATES.slice(0, DEMO_WORK_DAYS_PER_WEEK);

function buildWeekDatesIso(weekStartMonday: string): string[] {
  const [y, m, d] = weekStartMonday.split("-").map(Number);
  const start = new Date(y!, m! - 1, d!);
  if (Number.isNaN(start.getTime())) return [];
  const out: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const dt = new Date(start);
    dt.setDate(start.getDate() + i);
    const ys = dt.getFullYear();
    const ms = String(dt.getMonth() + 1).padStart(2, "0");
    const ds = String(dt.getDate()).padStart(2, "0");
    out.push(`${ys}-${ms}-${ds}`);
  }
  return out;
}

function attendanceMatrix(): DemoAttendanceEntry[] {
  const workerIds = demoWorkers.map((w) => w.id);
  const rows: DemoAttendanceEntry[] = [];
  for (const workerId of workerIds) {
    for (const date of DEMO_WORK_DATES) {
      let present = true;
      /** Ausencia demo: un ayudante falta un miércoles. */
      if (workerId === "demo-ay1" && date === "2026-04-29") {
        present = false;
      }
      rows.push({ workerId, date, present });
    }
  }
  return rows;
}

/** Registro de asistencia de la semana demo (lun–sáb laborales). */
export const demoAttendanceWeek: DemoAttendanceEntry[] = attendanceMatrix();

const workerById = new Map(demoWorkers.map((w) => [w.id, w]));

/**
 * Días pagados en la semana demo: días con asistencia marcada como presente
 * y fecha dentro de {@link DEMO_WEEK_DATES}.
 */
export function getPaidDays(workerId: string): number {
  const allowed = new Set(DEMO_WEEK_DATES);
  const counted = new Set<string>();
  for (const e of demoAttendanceWeek) {
    if (e.workerId !== workerId || !e.present) continue;
    if (!allowed.has(e.date)) continue;
    counted.add(e.date);
  }
  return counted.size;
}

export type DemoPayrollLine = {
  workerId: string;
  fullName: string;
  role: string;
  weeklySalary: number;
  paidDays: number;
  grossPay: number;
};

export type DemoPayrollResult = {
  weekStart: string;
  weekDates: readonly string[];
  lines: DemoPayrollLine[];
  totalGross: number;
};

/**
 * Nómina semanal demo: salario semanal × (días pagados / 6 días laborales).
 * Todo calculado en cliente (2 decimales).
 */
export function getPayroll(): DemoPayrollResult {
  const lines: DemoPayrollLine[] = demoWorkers.map((w) => {
    const paidDays = getPaidDays(w.id);
    const grossPay =
      Math.round(
        w.weeklySalary *
          (paidDays / DEMO_WORK_DAYS_PER_WEEK) *
          100
      ) / 100;
    return {
      workerId: w.id,
      fullName: w.fullName,
      role: w.role,
      weeklySalary: w.weeklySalary,
      paidDays,
      grossPay,
    };
  });

  const totalGross =
    Math.round(lines.reduce((s, l) => s + l.grossPay, 0) * 100) / 100;

  return {
    weekStart: DEMO_WEEK_START,
    weekDates: DEMO_WEEK_DATES,
    lines,
    totalGross,
  };
}

/** Gasto mock de materiales para la misma semana demo (MXN). Read-only. */
export const DEMO_WEEKLY_MATERIALS_COST = 47_250;

export type DemoWeeklyCosts = {
  labor: number;
  materials: number;
  total: number;
};

/** Costos semanales demo: mano de obra (nómina) + materiales (mock). */
export function getWeeklyCosts(): DemoWeeklyCosts {
  const labor = getPayroll().totalGross;
  const materials = DEMO_WEEKLY_MATERIALS_COST;
  const total = Math.round((labor + materials) * 100) / 100;
  return { labor, materials, total };
}

/** Subcontrato instalaciones eléctricas (demo): total contrato y saldo pendiente. */
export const DEMO_SUBCONTRACT_ELECTRIC_TOTAL = 130_000;
export const DEMO_SUBCONTRACT_ELECTRIC_PENDING = 45_000;
/** Pagado a la fecha (anticipo + pago 1). */
export const DEMO_SUBCONTRACT_ELECTRIC_PAID =
  DEMO_SUBCONTRACT_ELECTRIC_TOTAL - DEMO_SUBCONTRACT_ELECTRIC_PENDING;

/** lookup para UI */
export function getDemoWorker(id: string): DemoWorker | undefined {
  return workerById.get(id);
}

/** Etiquetas cortas para cabeceras de tabla (asistencia). */
export function labelWeekdayEs(dateIso: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(y!, m! - 1, d!);
  if (Number.isNaN(dt.getTime())) return dateIso;
  return new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric" }).format(dt);
}
