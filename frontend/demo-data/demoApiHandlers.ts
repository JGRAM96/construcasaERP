/**
 * Respuestas mock alineadas con el backend Express para modo `/demo/*`.
 * Mantener la misma forma JSON que los handlers reales.
 */

import { DEMO_ORGANIZATION_ID } from "@/lib/demoConstants";
import {
  DEMO_SUBCONTRACT_ELECTRIC_PAID,
  DEMO_SUBCONTRACT_ELECTRIC_PENDING,
  DEMO_SUBCONTRACT_ELECTRIC_TOTAL,
  DEMO_WEEK_DATES,
  DEMO_WEEK_START,
  demoAttendanceWeek,
  demoProject,
  demoWorkers,
  getPayroll,
  getWeeklyCosts,
} from "@/demo-data/demoData";
import { getDemoAdminDashboardPayload } from "@/demo-data/demoAdminDashboard";

const DEMO_PID = demoProject.id;

/** Misma lista que la UI y el seed del backend (`permissions.service` / `seedRolePermissions`). */
const DEMO_PERMISSION_RESOURCES = [
  "workers",
  "payroll",
  "attendance",
  "orders",
  "projects",
  "subcontracts",
  "estimations",
  "reports",
  "contracts",
  "materials",
  "organization",
  "financial",
] as const;

const DEMO_PERMISSION_ROLES = ["admin", "residente", "compras"] as const;

type DemoRolePermissionRow = {
  id: string;
  role: string;
  resource: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
};

/** Todas las casillas en true (demo “admin completo”). */
function demoPermissionsFullMatrix(): DemoRolePermissionRow[] {
  const rows: DemoRolePermissionRow[] = [];
  for (const role of DEMO_PERMISSION_ROLES) {
    for (const resource of DEMO_PERMISSION_RESOURCES) {
      rows.push({
        id: `demo-perm-${role}-${resource}`,
        role,
        resource,
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canApprove: true,
      });
    }
  }
  return rows;
}

function stripQuery(pathWithQuery: string): { pathname: string; searchParams: URLSearchParams } {
  const q = pathWithQuery.indexOf("?");
  if (q === -1) return { pathname: pathWithQuery, searchParams: new URLSearchParams() };
  return {
    pathname: pathWithQuery.slice(0, q),
    searchParams: new URLSearchParams(pathWithQuery.slice(q + 1)),
  };
}

function demoProjectApi() {
  return {
    id: demoProject.id,
    name: demoProject.name,
    clientName: demoProject.clientName,
    location: demoProject.location,
    budgetAmount: demoProject.budgetAmount,
    startDate: demoProject.startDate,
    endDate: demoProject.endDate,
    status: demoProject.status,
    createdAt: "2026-01-15T12:00:00.000Z",
    contractExtensionAmount: 175_000,
    contractExtensionDays: 21,
  };
}

function demoWorkersListApi() {
  return demoWorkers.map((w) => ({
    id: w.id,
    name: w.fullName,
    position: w.role,
    weeklySalary: w.weeklySalary,
    assignments: [{ project: { id: demoProject.id, name: demoProject.name } }],
  }));
}

/** Map ISO dates lun→sat en la semana demo a flags mon..sat */
function attendanceRecordsForWeek(weekStartParam: string) {
  const ws = weekStartParam.slice(0, 10);
  if (ws !== DEMO_WEEK_START) {
    return demoWorkers.map((w) => ({
      workerId: w.id,
      worker: {
        id: w.id,
        name: w.fullName,
        position: w.role,
      },
      mon: true,
      tue: true,
      wed: true,
      thu: true,
      fri: true,
      sat: true,
    }));
  }
  const monIso = DEMO_WEEK_DATES[0]!;
  const dayKeys = ["mon", "tue", "wed", "thu", "fri", "sat"] as const;
  return demoWorkers.map((w) => {
    const row: Record<string, unknown> = {
      workerId: w.id,
      worker: { id: w.id, name: w.fullName, position: w.role },
    };
    for (let i = 0; i < 6; i += 1) {
      const iso = DEMO_WEEK_DATES[i]!;
      const present = demoAttendanceWeek.some(
        (e) => e.workerId === w.id && e.date === iso && e.present
      );
      row[dayKeys[i]!] = present;
    }
    return row as {
      workerId: string;
      worker: { id: string; name: string; position: string };
      mon: boolean;
      tue: boolean;
      wed: boolean;
      thu: boolean;
      fri: boolean;
      sat: boolean;
    };
  });
}

function buildDemoPayrollDetail(id: string) {
  const py = getPayroll();
  const weekEndDate = DEMO_WEEK_DATES[6] ?? DEMO_WEEK_START;
  const base = {
    id,
    projectId: DEMO_PID,
    weekStart: `${DEMO_WEEK_START}T06:00:00.000Z`,
    weekEnd: `${weekEndDate}T23:59:59.000Z`,
    totalAmount: py.totalGross,
    status: id.includes("prev") ? "paid" : "draft",
    project: { id: DEMO_PID, name: demoProject.name },
  };

  const items = py.lines.map((line) => {
    const daily = Math.round((line.weeklySalary / 6) * 100) / 100;
    return {
      id: `demo-item-${line.workerId}`,
      workerId: line.workerId,
      daysWorked: line.paidDays,
      paidDays: line.paidDays,
      dailyRate: daily,
      bonus: 0,
      discount: 0,
      infonavit: 0,
      imss: 0,
      amount: line.grossPay,
      notes: null as string | null,
      contractPdfPath: null as string | null,
      worker: {
        id: line.workerId,
        name: line.fullName,
        position: line.role,
        weeklySalary: line.weeklySalary,
        rfc: null,
        curp: null,
        nss: null,
        documents: [] as { type: string; url: string | null }[],
      },
    };
  });

  return { ...base, items };
}

function financialSummaryFromDemo() {
  const payload = getDemoAdminDashboardPayload();
  const chart = payload.chartData[0];
  if (!chart) {
    return {
      budget: demoProject.budgetAmount,
      materialsCost: 0,
      laborCost: 0,
      subcontractsCost: 0,
      otherCosts: 0,
      income: 0,
      profit: 0,
      incomeBreakdown: { anticipo: 0, estimacion: 0 },
      costBreakdown: {
        materials: 0,
        labor: 0,
        subcontracts: 0,
        other: 0,
      },
    };
  }
  const cb = chart.costBreakdown;
  return {
    budget: chart.budget,
    materialsCost: cb.materials,
    laborCost: cb.labor,
    subcontractsCost: cb.subcontracts,
    otherCosts: cb.other,
    income: chart.income,
    profit: chart.profit,
    incomeBreakdown: chart.incomeBreakdown,
    costBreakdown: chart.costBreakdown,
  };
}

function demoCostHistory() {
  const wc = getWeeklyCosts();
  return [
    {
      weekStart: DEMO_WEEK_START,
      laborCost: wc.labor,
      materialsCost: wc.materials,
    },
  ];
}

function demoEstimations() {
  return {
    estimations: [
      {
        id: "demo-est-1",
        label: "Estimación 4 — bloque B",
        amount: 237_480,
        status: "paid",
        pdfUrl: null as string | null,
      },
    ],
  };
}

function demoOrdersFromPayload() {
  const payload = getDemoAdminDashboardPayload();
  return payload.allOrders.map((o) => ({
    ...o,
    projectId: DEMO_PID,
    notes: null as string | null,
    purchase: null,
    invoiceFileUrl: null as string | null,
  }));
}

function demoFinancialDashboardOrg() {
  const chart = getDemoAdminDashboardPayload().chartData[0];
  const fp = financialSummaryFromDemo();
  const cb = chart?.costBreakdown ?? fp.costBreakdown!;
  const totalCost =
    chart?.cost ?? cb.materials + cb.labor + cb.subcontracts + cb.other;
  return {
    generatedAt: new Date().toISOString(),
    projectCount: 1,
    totals: {
      budget: chart?.budget ?? demoProject.budgetAmount,
      payrollCost: cb.labor,
      materialsCost: cb.materials,
      subcontractsCost: cb.subcontracts,
      otherCosts: cb.other,
      totalCost,
      varianceVsBudget:
        Number(demoProject.budgetAmount) - totalCost,
      incomeAnticipo: chart?.incomeBreakdown.anticipo ?? 0,
      incomeEstimaciones: chart?.incomeBreakdown.estimacion ?? 0,
      profit: chart?.profit ?? 0,
      budgetUtilizationPercent:
        demoProject.budgetAmount > 0
          ? (totalCost / Number(demoProject.budgetAmount)) * 100
          : null,
    },
    projects: [
      {
        projectId: DEMO_PID,
        projectName: demoProject.name,
        budget: demoProject.budgetAmount as number,
        payrollCost: cb.labor,
        materialsCost: cb.materials,
        subcontractsCost: cb.subcontracts,
        otherCosts: cb.other,
        totalCost,
        varianceVsBudget: Number(demoProject.budgetAmount) - totalCost,
        incomeEstimaciones: chart?.incomeBreakdown.estimacion ?? 0,
        profit: chart?.profit ?? 0,
      },
    ],
  };
}

/**
 * Resuelve GET y mutaciones demo; lanza Error si no hay stub (mensaje para diagnóstico).
 */
export async function resolveDemoApi(
  pathWithQuery: string,
  method: string,
  body?: unknown
): Promise<unknown> {
  const { pathname, searchParams } = stripQuery(pathWithQuery);
  const m = method.toUpperCase();

  /* ---------- Mutaciones genéricas (sin persistencia) ---------- */
  if (m === "DELETE") {
    return {};
  }

  if (m === "PUT" && pathname.match(/^\/projects\/[^/]+\/attendance$/)) {
    const parsed = body as { records?: unknown[] };
    return { records: parsed?.records ?? [] };
  }

  if (m === "PATCH" && pathname.match(/^\/payroll\/[^/]+\/items$/)) {
    return buildDemoPayrollDetail(pathname.split("/")[2] ?? "demo-payroll-current");
  }

  if (m === "PATCH" && pathname.match(/^\/permissions\/[^/]+$/)) {
    const id = pathname.split("/")[2]!;
    const row = demoPermissionsFullMatrix().find((r) => r.id === id);
    const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const base: DemoRolePermissionRow = row ?? {
      id,
      role: "admin",
      resource: "workers",
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: true,
      canApprove: true,
    };
    const next = { ...base };
    if (typeof b.canView === "boolean") next.canView = b.canView;
    if (typeof b.canCreate === "boolean") next.canCreate = b.canCreate;
    if (typeof b.canEdit === "boolean") next.canEdit = b.canEdit;
    if (typeof b.canDelete === "boolean") next.canDelete = b.canDelete;
    if (typeof b.canApprove === "boolean") next.canApprove = b.canApprove;
    return next;
  }

  if (m === "POST") {
    if (pathname === "/projects") {
      const b = body as Record<string, unknown>;
      return {
        id: `demo-new-${Date.now()}`,
        name: String(b.name ?? "Obra"),
        clientName: String(b.clientName ?? ""),
        location: (b.location as string) ?? null,
        budgetAmount: Number(b.budgetAmount ?? 0),
        startDate: (b.startDate as string) ?? null,
        endDate: (b.endDate as string) ?? null,
        status: "active",
        createdAt: new Date().toISOString(),
      };
    }
    if (
      pathname === `/projects/${DEMO_PID}/payroll/generate` ||
      pathname === "/payroll/generate/force"
    ) {
      return { id: "demo-payroll-current", payrollId: "demo-payroll-current" };
    }
    if (pathname === `/projects/${DEMO_PID}/payroll/ensure-contracts`) {
      return { successCount: 0, skippedCount: 9, failed: [] };
    }
    return { ok: true, id: `demo-${Date.now()}` };
  }

  if (m !== "GET" && m !== "HEAD") {
    return {};
  }

  /* ---------- GET por ruta ---------- */
  if (pathname === "/organizations/me") {
    return {
      organizations: [
        {
          id: DEMO_ORGANIZATION_ID,
          name: "Organización demo",
          role: "owner",
          subscriptionStatus: "active",
          trialEndsAt: null,
          hasDemoSeedContent: false,
        },
      ],
    };
  }

  if (pathname === "/permissions/me") {
    return {
      permissions: DEMO_PERMISSION_RESOURCES.map((resource) => ({
        resource,
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canApprove: true,
      })),
    };
  }

  if (pathname === "/permissions") {
    return { permissions: demoPermissionsFullMatrix() };
  }

  if (pathname === "/user/plan") {
    return {
      planType: "ENTERPRISE",
      billingPlanType: "ENTERPRISE",
      plan: "ENTERPRISE",
      limits: {
        globalDashboard: true,
        financialAccess: true,
      },
      usage: { projects: 1, workers: demoWorkers.length, users: 1 },
      billing: { subscriptionStatus: "active", currentPeriodEnd: null },
      contractsUsed: null,
      contractsLimit: null,
    };
  }

  if (pathname === "/projects") {
    return { projects: [demoProjectApi()] };
  }

  if (pathname === `/projects/${DEMO_PID}`) {
    return demoProjectApi();
  }

  if (pathname === "/workers") {
    return { workers: demoWorkersListApi() };
  }

  if (pathname.match(/^\/workers\/[^/]+$/)) {
    const wid = pathname.split("/")[2]!;
    const w = demoWorkers.find((x) => x.id === wid);
    if (!w) return {};
    return {
      id: w.id,
      name: w.fullName,
      position: w.role,
      weeklySalary: w.weeklySalary,
      phone: null,
      assignments: [{ project: { id: DEMO_PID, name: demoProject.name } }],
    };
  }

  if (pathname.match(/^\/workers\/[^/]+\/contracts$/)) {
    return { workerContracts: [] };
  }

  if (pathname === `/projects/${DEMO_PID}/workers`) {
    return { workers: demoWorkersListApi() };
  }

  if (pathname === `/projects/${DEMO_PID}/workers/available`) {
    return { workers: [] };
  }

  if (pathname.startsWith(`/projects/${DEMO_PID}/attendance`)) {
    const ws = searchParams.get("weekStart") ?? DEMO_WEEK_START;
    return { records: attendanceRecordsForWeek(ws) };
  }

  if (pathname === `/projects/${DEMO_PID}/payroll/contract-warnings`) {
    return { workers: [], issueCount: 0, staleDays: 0 };
  }

  if (pathname === `/projects/${DEMO_PID}/payroll/ensure-contracts`) {
    return { successCount: 0, skippedCount: 0, failed: [] };
  }

  if (pathname.startsWith("/contracts/templates")) {
    return {
      templates: [{ id: "demo-template-1", name: "Contrato demo" }],
    };
  }

  if (pathname === "/payroll") {
    const payload = getDemoAdminDashboardPayload();
    return { payrolls: payload.payrolls };
  }

  if (pathname.match(/^\/payroll\/[^/]+$/)) {
    const id = pathname.split("/")[2]!;
    return buildDemoPayrollDetail(id);
  }

  if (pathname === "/reports/weekly-summary") {
    const py = getPayroll();
    return {
      weekStart: DEMO_WEEK_START,
      weekEnd: DEMO_WEEK_DATES[6] ?? DEMO_WEEK_START,
      payroll: {
        totalPayroll: py.totalGross,
        totalDeductions: 0,
        totalNet: py.totalGross,
      },
      pendingSupplierPayments: 0,
      pendingOrders: demoOrdersFromPayload()
        .filter((o) => o.status === "pending")
        .map((o) => ({
          id: o.id,
          projectId: DEMO_PID,
          projectName: demoProject.name,
          status: o.status,
          createdAt: o.createdAt,
          notes: o.notes ?? null,
        })),
    };
  }

  if (pathname === `/reports/projects/${DEMO_PID}/financial-summary`) {
    return financialSummaryFromDemo();
  }

  if (pathname === `/projects/${DEMO_PID}/cost-history`) {
    return demoCostHistory();
  }

  if (pathname === `/projects/${DEMO_PID}/estimations`) {
    return demoEstimations();
  }

  if (pathname.startsWith(`/projects/${DEMO_PID}/resident-summary`)) {
    return {
      project: { budgetAmount: demoProject.budgetAmount },
      estimations: { totalEstimated: 1_100_000 },
    };
  }

  if (pathname === `/projects/${DEMO_PID}/financial-movements`) {
    const chart = getDemoAdminDashboardPayload().chartData[0];
    return { movements: chart?.movements ?? [] };
  }

  if (pathname === `/projects/${DEMO_PID}/orders`) {
    return { orders: demoOrdersFromPayload() };
  }

  if (pathname.match(/^\/orders\/[^/]+$/)) {
    const id = pathname.split("/")[2]!;
    const list = demoOrdersFromPayload();
    const found = list.find((o) => o.id === id);
    return (
      found ?? {
        id,
        status: "approved",
        createdAt: new Date().toISOString(),
        items: [],
      }
    );
  }

  if (pathname === "/reports/financial-dashboard") {
    return demoFinancialDashboardOrg();
  }

  if (pathname === "/materials/overview") {
    return {
      orders: [],
      materialTotals: [],
      averagePrices: [],
    };
  }

  if (pathname.startsWith("/materials/search")) {
    return { materials: [] };
  }

  if (pathname === "/suppliers") {
    return { suppliers: [] };
  }

  if (pathname === "/contracts") {
    return { contracts: [] };
  }

  if (pathname === `/projects/${DEMO_PID}/subcontracts`) {
    return {
      subcontracts: [
        {
          id: "demo-sub-el",
          projectId: DEMO_PID,
          name: "Instalaciones eléctricas",
          totalAmount: DEMO_SUBCONTRACT_ELECTRIC_TOTAL,
          paidAmount: DEMO_SUBCONTRACT_ELECTRIC_PAID,
          status: "active",
          createdAt: "2026-04-01T12:00:00.000Z",
          payments: [
            {
              id: "demo-pay-1",
              amount: 40_000,
              type: "anticipo",
              date: "2026-04-09",
              receiptPdfPath: null,
              createdAt: "2026-04-09T12:00:00.000Z",
            },
            {
              id: "demo-pay-2",
              amount: 45_000,
              type: "avance",
              date: "2026-04-22",
              receiptPdfPath: null,
              createdAt: "2026-04-22T12:00:00.000Z",
            },
          ],
        },
      ],
    };
  }

  if (pathname === "/billing/confirm-session") {
    return { ok: true };
  }

  throw new Error(`[demo] Sin datos mock: ${method} ${pathWithQuery}`);
}
