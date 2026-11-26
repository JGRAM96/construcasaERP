import type { AdminDashboardProject } from "./adminDashboardTypes";

export function formatCurrency(value: number | string): string {
  const n = typeof value === "string" ? parseFloat(value) : value;
  if (isNaN(n)) return "—";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatDate(s: string): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime())
    ? s
    : d.toLocaleDateString("es-MX", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

export function formatWeekRange(ws: string, we: string): string {
  const ds = ws?.slice(0, 10) ?? "";
  const de = we?.slice(0, 10) ?? "";
  if (!ds || !de) return "—";
  return `${formatDate(ds)} – ${formatDate(de)}`;
}

export const CHART_COLORS = {
  budget: "#94a3b8",
  extension: "#64748b",
  cost: "#475569",
  elapsed: "#94a3b8",
  remaining: "#64748b",
  remainingExt: "#94a3b8",
  collected: "#94a3b8",
  remainingEst: "#cbd5e1",
};

/** Desglose costos: materiales=azul, nómina=naranja, subcontratos=morado */
export const COST_BREAKDOWN_COLORS = {
  materials: "#2563eb",
  labor: "#ea580c",
  subcontracts: "#7c3aed",
  other: "#64748b",
};

export function formatCostCurrency(value: number | string | unknown): string {
  const n = Number(value);
  if (isNaN(n)) return "—";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n);
}

export const PROFIT_NEAR_ZERO_THRESHOLD = 5000;

export function getHealthStatus(profit: number): {
  emoji: string;
  label: string;
  colorClass: string;
} {
  if (profit > PROFIT_NEAR_ZERO_THRESHOLD) {
    return { emoji: "🟢", label: "Saludable", colorClass: "text-[#16a34a]" };
  }
  if (profit >= 0 && profit <= PROFIT_NEAR_ZERO_THRESHOLD) {
    return { emoji: "🟡", label: "Margen bajo", colorClass: "text-[#78716c]" };
  }
  return { emoji: "🔴", label: "Atención", colorClass: "text-[#dc2626]" };
}

export function getProfitStatus(profit: number): {
  colorClass: string;
  bgClass: string;
  message: string;
} {
  if (Math.abs(profit) < PROFIT_NEAR_ZERO_THRESHOLD) {
    return {
      colorClass: "text-[#78716c]",
      bgClass: "bg-stone-50 border-stone-200",
      message: "Margen muy bajo",
    };
  }
  if (profit > 0) {
    return {
      colorClass: "text-[#16a34a]",
      bgClass: "bg-green-50 border-green-200",
      message: "Estás ganando en esta obra",
    };
  }
  return {
    colorClass: "text-[#dc2626]",
    bgClass: "bg-red-50 border-red-200",
    message: "Esta obra está perdiendo dinero",
  };
}

export function formatProfitDisplay(profit: number): string {
  const n = Number(profit);
  if (isNaN(n)) return "—";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
    signDisplay: "always",
  }).format(n);
}

/** Para StatCard «presupuesto total»: misma suma que el dashboard admin. */
export function sumProjectBudgets(projects: AdminDashboardProject[]): number {
  return projects.reduce((sum, p) => {
    const raw =
      typeof p.budgetAmount === "string"
        ? parseFloat(p.budgetAmount)
        : (p.budgetAmount ?? 0);
    return sum + (isNaN(raw) ? 0 : raw);
  }, 0);
}
