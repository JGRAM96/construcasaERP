"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import type { ProjectChartData } from "./adminDashboardTypes";
import {
  CHART_COLORS,
  COST_BREAKDOWN_COLORS,
  formatCostCurrency,
  formatDate,
  formatProfitDisplay,
  getHealthStatus,
  getProfitStatus,
} from "./adminDashboardFormat";

export function ProjectCharts({
  data,
  onCostClick,
  onEstimationsClick,
  onTimeClick,
  onNavigateToOrders,
  onNavigateToPayroll,
  onNavigateToSubcontracts,
}: {
  data: ProjectChartData;
  onCostClick: () => void;
  onEstimationsClick: () => void;
  onTimeClick: () => void;
  onNavigateToOrders: () => void;
  onNavigateToPayroll: () => void;
  onNavigateToSubcontracts: () => void;
}) {
  const [showIncomeDetail, setShowIncomeDetail] = useState(false);
  const [showCostDetail, setShowCostDetail] = useState(false);
  const {
    project,
    budget,
    extension,
    cost,
    profit,
    incomeBreakdown,
    costBreakdown,
    movements,
    originalDays,
    extDays,
    elapsedDays,
    collected,
    remainingEst,
  } = data;
  const total = budget + extension;
  const totalDays = originalDays + extDays;

  const budgetData = [
    {
      name: "Presupuesto",
      value: Math.max(0, budget - cost),
      color: CHART_COLORS.budget,
    },
    {
      name: "Ampliación",
      value: Math.max(0, extension - Math.max(0, cost - budget)),
      color: CHART_COLORS.extension,
    },
    { name: "Lo gastado", value: Math.min(cost, total), color: CHART_COLORS.cost },
  ].filter((d) => d.value > 0);

  const timeData = [
    {
      name: "Transcurridos",
      value: Math.min(elapsedDays, totalDays),
      color: CHART_COLORS.elapsed,
    },
    {
      name: "Restantes orig.",
      value: Math.max(0, originalDays - elapsedDays),
      color: CHART_COLORS.remaining,
    },
    {
      name: "Restantes ampl.",
      value: Math.max(
        0,
        extDays - Math.max(0, elapsedDays - originalDays)
      ),
      color: CHART_COLORS.remainingExt,
    },
  ].filter((d) => d.value > 0);

  const estData = [
    { name: "Cobrado", value: collected, color: CHART_COLORS.collected },
    { name: "Restante", value: remainingEst, color: CHART_COLORS.remainingEst },
  ].filter((d) => d.value > 0);

  const costBreakdownData = [
    {
      name: "Materiales",
      value: costBreakdown.materials,
      section: "orders" as const,
      color: COST_BREAKDOWN_COLORS.materials,
    },
    {
      name: "Nómina",
      value: costBreakdown.labor,
      section: "payroll" as const,
      color: COST_BREAKDOWN_COLORS.labor,
    },
    {
      name: "Subcontratos",
      value: costBreakdown.subcontracts,
      section: "subcontracts" as const,
      color: COST_BREAKDOWN_COLORS.subcontracts,
    },
    {
      name: "Otros",
      value: costBreakdown.other,
      section: null,
      color: COST_BREAKDOWN_COLORS.other,
    },
  ].filter((d) => d.value > 0);

  const handleCostBreakdownClick = (_: unknown, index: number) => {
    const item = costBreakdownData[index];
    if (!item) return;
    if (item.section === "orders") onNavigateToOrders();
    else if (item.section === "payroll") onNavigateToPayroll();
    else if (item.section === "subcontracts") onNavigateToSubcontracts();
    else onCostClick();
  };

  const handleBudgetClick = (_: unknown, index: number) => {
    if (budgetData[index]?.name === "Lo gastado") onCostClick();
    else onTimeClick();
  };

  const profitStatus = getProfitStatus(profit);
  const healthStatus = getHealthStatus(profit);

  return (
    <div className="rounded-lg bg-white p-4 sm:p-5 shadow-sm border border-slate-100 w-full min-w-0 overflow-hidden">
      <button
        type="button"
        onClick={() => onCostClick()}
        className={`w-full min-w-0 overflow-hidden text-left rounded-xl p-6 sm:p-8 mb-4 border-2 transition-opacity hover:opacity-95 ${profitStatus.bgClass}`}
      >
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <h3 className="text-sm sm:text-base font-semibold text-tuvia-dark/80 truncate">
            {project.name}
          </h3>
          <span
            className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${healthStatus.colorClass}`}
          >
            {healthStatus.emoji} {healthStatus.label}
          </span>
        </div>
        <p
          className={`text-3xl sm:text-5xl md:text-6xl font-bold tabular-nums leading-tight break-words ${profitStatus.colorClass}`}
        >
          {formatProfitDisplay(profit)}
        </p>
        <p className={`text-sm sm:text-base font-medium mt-2 ${profitStatus.colorClass}`}>
          {profitStatus.message}
        </p>
      </button>

      {(() => {
        const { anticipo, estimacion } = incomeBreakdown;
        const dineroDisponible = anticipo + estimacion;
        const ingresosReales = estimacion;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 w-full min-w-0 overflow-hidden">
            <div className="rounded-lg bg-slate-50/80 p-3 w-full min-w-0 overflow-hidden">
              <p className="text-xs sm:text-sm font-medium text-slate-500">Dinero disponible</p>
              <p className="text-sm sm:text-base font-semibold text-tuvia-dark mt-0.5 break-words">
                {formatCostCurrency(dineroDisponible)}
              </p>
              <p className="text-xs text-slate-400 mt-0.5 hidden sm:block">
                Anticipos + estimaciones
              </p>
            </div>
            <div className="rounded-lg bg-slate-50/80 p-3 min-w-0 w-full overflow-hidden">
              <p className="text-xs sm:text-sm font-medium text-slate-500">Ingresos reales</p>
              <p className="text-sm sm:text-base font-semibold text-tuvia-dark mt-0.5 break-words">
                {formatCostCurrency(ingresosReales)}
              </p>
              <p className="text-xs text-slate-400 mt-0.5 hidden sm:block">
                Solo estimaciones cobradas
              </p>
            </div>
            <div className="rounded-lg bg-slate-50/80 p-3 min-w-0 w-full overflow-hidden">
              <p className="text-xs sm:text-sm font-medium text-slate-500">Lo que has gastado</p>
              <p className="text-sm sm:text-base font-semibold text-tuvia-dark mt-0.5 break-words">
                {formatCostCurrency(cost)}
              </p>
            </div>
          </div>
        );
      })()}

      <div className="space-y-4 pt-4 mt-4 border-t border-slate-100 w-full min-w-0 overflow-hidden">
        <div className="space-y-2 w-full min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowCostDetail((v) => !v)}
            className="text-xs font-medium text-tuvia-primary hover:underline flex items-center gap-0.5"
          >
            Desglose de lo gastado{" "}
            {showCostDetail ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          {showCostDetail && (
            <div className="space-y-1 text-xs text-tuvia-dark/80 bg-slate-50 rounded-lg p-3">
              <div className="flex justify-between">
                <span>Materiales</span>
                <span>{formatCostCurrency(costBreakdown.materials)}</span>
              </div>
              <div className="flex justify-between">
                <span>Nómina</span>
                <span>{formatCostCurrency(costBreakdown.labor)}</span>
              </div>
              <div className="flex justify-between">
                <span>Subcontratos</span>
                <span>{formatCostCurrency(costBreakdown.subcontracts)}</span>
              </div>
              <div className="flex justify-between">
                <span>Otros</span>
                <span>{formatCostCurrency(costBreakdown.other)}</span>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowIncomeDetail((v) => !v)}
            className="text-xs font-medium text-tuvia-primary hover:underline flex items-center gap-0.5"
          >
            Desglose de lo cobrado{" "}
            {showIncomeDetail ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
          {showIncomeDetail && (
            <div className="space-y-1 text-xs text-tuvia-dark/80 bg-slate-50 rounded-lg p-3">
              <div className="flex justify-between">
                <span>Anticipos</span>
                <span>{formatCostCurrency(incomeBreakdown.anticipo)}</span>
              </div>
              <div className="flex justify-between">
                <span>Estimaciones</span>
                <span>{formatCostCurrency(incomeBreakdown.estimacion)}</span>
              </div>
            </div>
          )}
        </div>

        {movements.length > 0 && (
          <div className="mb-3 w-full min-w-0 overflow-hidden">
            <p className="text-xs sm:text-sm font-medium text-slate-400 mb-1.5">
              Movimientos recientes
            </p>
            <div className="space-y-1 max-h-24 overflow-y-auto overflow-x-hidden">
              {movements.slice(0, 8).map((m, i) => {
                const isIncome = m.type === "income";
                const amt = Number(m.amount);
                return (
                  <div
                    key={i}
                    className="flex justify-between items-center text-xs py-1 px-2 rounded bg-slate-50/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-tuvia-dark truncate">{m.concept}</p>
                      <p className="text-tuvia-dark/60">
                        {formatDate(m.date)} · {m.type}
                        {m.subtype ? ` (${m.subtype})` : ""}
                      </p>
                    </div>
                    <span
                      className={`font-semibold shrink-0 ml-2 ${isIncome ? "text-green-600" : "text-red-600"}`}
                    >
                      {isIncome ? "+" : "-"}
                      {formatCostCurrency(Math.abs(amt))}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0 w-full overflow-hidden">
          <div className="w-full min-w-0 overflow-hidden">
            <p className="text-xs sm:text-sm font-medium text-slate-400 mb-1 truncate">
              Presupuesto vs lo gastado
            </p>
            {budgetData.length > 0 ? (
              <div className="w-full min-w-0 overflow-hidden h-20 sm:h-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={budgetData}
                      cx="50%"
                      cy="50%"
                      innerRadius={22}
                      outerRadius={40}
                      paddingAngle={2}
                      dataKey="value"
                      onClick={handleBudgetClick}
                      cursor="pointer"
                    >
                      {budgetData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">Sin datos</p>
            )}
          </div>
          <div className="w-full min-w-0 overflow-hidden">
            <p className="text-xs sm:text-sm font-medium text-slate-400 mb-1 truncate">Tiempo</p>
            {timeData.length > 0 ? (
              <div className="w-full min-w-0 overflow-hidden h-20 sm:h-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={timeData}
                      cx="50%"
                      cy="50%"
                      innerRadius={22}
                      outerRadius={40}
                      paddingAngle={2}
                      dataKey="value"
                      onClick={() => onTimeClick()}
                      cursor="pointer"
                    >
                      {timeData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">Sin fechas</p>
            )}
          </div>
          <div className="w-full min-w-0 overflow-hidden">
            <p className="text-xs sm:text-sm font-medium text-slate-400 mb-1 truncate">Estimaciones</p>
            {estData.length > 0 ? (
              <div className="w-full min-w-0 overflow-hidden h-20 sm:h-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={estData}
                      cx="50%"
                      cy="50%"
                      innerRadius={22}
                      outerRadius={40}
                      paddingAngle={2}
                      dataKey="value"
                      onClick={() => onEstimationsClick()}
                      cursor="pointer"
                    >
                      {estData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">Sin datos</p>
            )}
          </div>
          <div className="w-full min-w-0 overflow-hidden">
            <p className="text-xs sm:text-sm font-medium text-slate-400 mb-1 truncate">
              Desglose de costos
            </p>
            {costBreakdownData.length > 0 ? (
              <div className="w-full min-w-0 overflow-hidden h-20 sm:h-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={costBreakdownData}
                      cx="50%"
                      cy="50%"
                      innerRadius={22}
                      outerRadius={40}
                      paddingAngle={2}
                      dataKey="value"
                      onClick={handleCostBreakdownClick}
                      cursor="pointer"
                    >
                      {costBreakdownData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center">Sin datos</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
