/**
 * Payload para {@link AdminDashboardView} en /demo (mismos tipos que el dashboard admin).
 */

import type {
  AdminDashboardOrder,
  AdminDashboardPayroll,
  AdminDashboardProject,
  FinancialMovement,
  ProjectChartData,
} from "@/components/dashboard/adminDashboardTypes";
import {
  DEMO_SUBCONTRACT_ELECTRIC_PAID,
  DEMO_WEEK_DATES,
  DEMO_WEEK_START,
  demoProject,
  getPayroll,
  getWeeklyCosts,
} from "./demoData";

const DEMO_PID = demoProject.id;

/**
 * Semanas acumuladas asumidas para costos demo (mano de obra + materiales semanales),
 * alineado en orden de magnitud con ~16 semanas entre inicio de obra y la fecha “hoy” del demo.
 */
const DEMO_ACCUMULATED_WEEKS = 16;

function daysBetween(start: Date, end: Date): number {
  const s = new Date(start);
  s.setHours(0, 0, 0, 0);
  const e = new Date(end);
  e.setHours(0, 0, 0, 0);
  return Math.max(
    0,
    Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24))
  );
}

function buildChartRow(): ProjectChartData {
  const weeklyPayroll = getPayroll();
  const weeklyCosts = getWeeklyCosts();

  const budget = demoProject.budgetAmount;
  /** Ampliación contractual típica (~3–4 % del presupuesto base). */
  const extension = 175_000;
  /** Acumulado ilustrativo a partir de la nómina y materiales semanales demo. */
  const labor =
    Math.round(weeklyPayroll.totalGross * DEMO_ACCUMULATED_WEEKS * 100) / 100;
  const materials =
    Math.round(weeklyCosts.materials * DEMO_ACCUMULATED_WEEKS * 100) / 100;
  /** Otros subcontratos obra (sin electricista); electricista: pagado a la fecha (anticipo + pago 1). */
  const subcontractsOther = 307_500;
  const subcontractsElectricPaid = DEMO_SUBCONTRACT_ELECTRIC_PAID;
  const subcontracts = Math.round((subcontractsOther + subcontractsElectricPaid) * 100) / 100;
  const other = 131_880;
  const cost = Math.round((labor + materials + subcontracts + other) * 100) / 100;

  /** Ajustado para margen coherente tras aumento de plantilla y nómina semanal. */
  const anticipo = 1_080_000;
  const estimacion = 912_000;
  const income = Math.round((anticipo + estimacion) * 100) / 100;
  const profit = Math.round((income - cost) * 100) / 100;

  const start = demoProject.startDate
    ? new Date(demoProject.startDate)
    : new Date("2026-01-15");
  const end = demoProject.endDate
    ? new Date(demoProject.endDate)
    : new Date("2026-12-15");
  const today = new Date("2026-04-29");
  const originalDays =
    start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())
      ? Math.max(0, daysBetween(start, end))
      : 0;
  const extDays = 21;
  const totalDays = originalDays + extDays;
  const elapsedDays =
    !Number.isNaN(start.getTime())
      ? Math.max(
          0,
          Math.min(totalDays, daysBetween(start, today))
        )
      : 0;
  const remainingDays = Math.max(0, totalDays - elapsedDays);

  const contractCap = budget + extension;
  /** Total cobrado (anticipo + estimaciones aplicadas al contrato). */
  const collected = Math.min(income, contractCap);
  const collectedCapped = collected;
  const remainingEst = Math.max(0, contractCap - collectedCapped);

  const nominaSpei = Math.round(weeklyPayroll.totalGross * 100) / 100;
  const movements: FinancialMovement[] = [
    {
      date: "2026-04-28",
      type: "expense",
      subtype: null,
      concept: "Rentas de andamio y puntales — abril",
      amount: -34_750,
    },
    {
      date: "2026-04-26",
      type: "income",
      subtype: "estimacion",
      concept: "Estimación 4 — bloque B (finiquito parcial)",
      amount: 237_480,
    },
    {
      date: "2026-04-24",
      type: "expense",
      subtype: null,
      concept: "Nómina semanal — transferencia SPEI",
      amount: -nominaSpei,
    },
    {
      date: "2026-04-22",
      type: "expense",
      subtype: null,
      concept: "Subcontrato electricista — pago 1 (saldo pendiente $45,000 MXN)",
      amount: -45_000,
    },
    {
      date: "2026-04-21",
      type: "expense",
      subtype: null,
      concept: "Cemex — cemento y arena (pedido aprobado)",
      amount: -91_340,
    },
    {
      date: "2026-04-17",
      type: "income",
      subtype: "anticipo",
      concept: "Anticipo no. 2 — OC cliente",
      amount: 162_500,
    },
    {
      date: "2026-04-09",
      type: "expense",
      subtype: null,
      concept: "Subcontrato electricista — anticipo (contrato 130,000 MXN)",
      amount: -40_000,
    },
  ];

  const project: AdminDashboardProject = {
    id: DEMO_PID,
    name: demoProject.name,
    budgetAmount: budget,
    contractExtensionAmount: extension,
    startDate: demoProject.startDate,
    endDate: demoProject.endDate,
    contractExtensionDays: extDays,
  };

  return {
    project,
    budget,
    extension,
    cost,
    income,
    profit,
    incomeBreakdown: { anticipo, estimacion },
    costBreakdown: {
      materials,
      labor,
      subcontracts,
      other,
    },
    movements,
    originalDays,
    extDays,
    elapsedDays,
    remainingDays,
    collected: collectedCapped,
    remainingEst,
  };
}

function buildOrders(): AdminDashboardOrder[] {
  const base = {
    project: { id: DEMO_PID, name: demoProject.name },
  };
  return [
    {
      id: "demo-order-3",
      status: "pending",
      createdAt: "2026-04-29T11:05:00.000Z",
      ...base,
      items: [
        {
          materialName: "Cal hidráulica CH — saco 40 kg",
          quantity: 28,
          unit: "saco",
        },
      ],
    },
    {
      id: "demo-order-2",
      status: "approved",
      createdAt: "2026-04-28T14:30:00.000Z",
      ...base,
      items: [{ materialName: "Cemento Portland CPO 40 kg", quantity: 45, unit: "bolsa" }],
    },
    {
      id: "demo-order-1",
      status: "purchased",
      createdAt: "2026-04-22T09:40:00.000Z",
      ...base,
      items: [{ materialName: "Varilla corrugada grado 420 — 3/8\"", quantity: 140, unit: "pieza" }],
    },
  ].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

function buildPayrolls(): AdminDashboardPayroll[] {
  const py = getPayroll();
  const weekEndDate = DEMO_WEEK_DATES[6] ?? DEMO_WEEK_START;
  /** Semana anterior: 9 personas × semana completa (lun–sáb). */
  const prevWeekTotal =
    4 * 3_800 +
    4 * 2_800 +
    4_500;
  return [
    {
      id: "demo-payroll-current",
      weekStart: `${DEMO_WEEK_START}T06:00:00.000Z`,
      weekEnd: `${weekEndDate}T23:59:59.000Z`,
      totalAmount: py.totalGross,
      status: "draft",
      createdAt: "2026-04-27T09:00:00.000Z",
      project: { id: DEMO_PID, name: demoProject.name },
    },
    {
      id: "demo-payroll-prev",
      weekStart: `2026-04-20T06:00:00.000Z`,
      weekEnd: `2026-04-26T23:59:59.000Z`,
      totalAmount: prevWeekTotal,
      status: "paid",
      createdAt: "2026-04-20T09:15:00.000Z",
      project: { id: DEMO_PID, name: demoProject.name },
    },
  ];
}

export function getDemoAdminDashboardPayload(): {
  projects: AdminDashboardProject[];
  chartData: ProjectChartData[];
  allOrders: AdminDashboardOrder[];
  payrolls: AdminDashboardPayroll[];
} {
  const chartData = [buildChartRow()];
  const projects: AdminDashboardProject[] = chartData.map((c) => c.project);

  return {
    projects,
    chartData,
    allOrders: buildOrders(),
    payrolls: buildPayrolls(),
  };
}
