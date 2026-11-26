import { logAppWarn } from "../../core/logging/logger";

/**
 * Logs estructurados para validaciones defensivas (data guard) en nómina / ledger.
 */

export type DataGuardModule = "attendance" | "payroll" | "financial";

export type DataGuardLogPayload = {
  workerId?: string;
  projectId?: string;
  organizationId?: string;
  payrollId?: string;
  valid: boolean;
  reason?: string;
};

export function dataGuardLog(
  module: DataGuardModule,
  payload: DataGuardLogPayload
): void {
  logAppWarn("dataGuard", "Data guard validation failed", {
    module,
    workerId: payload.workerId,
    projectId: payload.projectId,
    organizationId: payload.organizationId,
    payrollId: payload.payrollId,
    valid: payload.valid,
    reason: payload.reason,
  });
}
