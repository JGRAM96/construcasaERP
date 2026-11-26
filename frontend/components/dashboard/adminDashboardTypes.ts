export type AdminDashboardProject = {
  id: string;
  name: string;
  budgetAmount: number | string;
  contractExtensionAmount?: number | string | null;
  startDate?: string | null;
  endDate?: string | null;
  contractExtensionDays?: number | null;
};

export type IncomeBreakdown = { anticipo: number; estimacion: number };
export type CostBreakdown = {
  materials: number;
  labor: number;
  subcontracts: number;
  other: number;
};
export type FinancialMovement = {
  date: string;
  type: string;
  subtype: string | null;
  concept: string;
  amount: number;
};

export type ProjectChartData = {
  project: AdminDashboardProject;
  budget: number;
  extension: number;
  cost: number;
  income: number;
  profit: number;
  incomeBreakdown: IncomeBreakdown;
  costBreakdown: CostBreakdown;
  movements: FinancialMovement[];
  originalDays: number;
  extDays: number;
  elapsedDays: number;
  remainingDays: number;
  collected: number;
  remainingEst: number;
};

export type AdminDashboardOrder = {
  id: string;
  status: string;
  createdAt: string;
  project?: { id: string; name: string };
  items?: Array<{ materialName: string; quantity: number | string; unit: string }>;
};

export type AdminDashboardPayroll = {
  id: string;
  weekStart: string;
  weekEnd: string;
  totalAmount: number | string;
  status?: string;
  createdAt: string;
  project?: { id: string; name: string };
};
