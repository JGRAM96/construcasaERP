/**
 * Middleware Prisma: inyecta `where.organizationId` en modelos multi-tenant.
 * Requiere ALS activo: `continueWithOrganizationContextForRequest` (rutas con org),
 * `runWithOrganizationContext` / `runWithBypassOrganizationScope` con await, o bypass explícito.
 */

import type { PrismaClient } from "@prisma/client";
import {
  getOrganizationScope,
  OrganizationContextRequiredError,
} from "./organizationContext";

/**
 * Modelos con columna obligatoria `organization_id` (tenant isolation).
 */
const ORGANIZATION_SCOPED_MODELS = new Set<string>([
  "Attendance",
  "Contract",
  "ContractTemplateCustom",
  "OrganizationUser",
  "OrganizationInvitation",
  "Project",
  "FinancialMovement",
  "Worker",
  "Supplier",
]);

/** Operaciones que requieren ALS de org pero NO admiten `AND` + `organizationId` en `where` (Prisma WhereUniqueInput). */
const UNIQUE_WHERE_ACTIONS = new Set<string>([
  "findUnique",
  "update",
  "delete",
  "upsert",
]);

/**
 * Solo estas acciones inyectan `organizationId` en `where`.
 * findUnique / update / delete / upsert: el aislamiento tenant debe validarse en controllers/servicios
 * (p. ej. comparar `entity.organizationId` con `req.organizationId`).
 */
const ACTIONS_WITH_INJECTED_ORG_WHERE = new Set<string>([
  "findMany",
  "findFirst",
  "count",
  "aggregate",
  "groupBy",
  "updateMany",
  "deleteMany",
]);

const ENFORCED_ACTIONS = new Set<string>([
  ...UNIQUE_WHERE_ACTIONS,
  ...ACTIONS_WITH_INJECTED_ORG_WHERE,
]);

function mergeWhere(
  where: Record<string, unknown> | undefined,
  organizationId: string
): Record<string, unknown> {
  const orgClause = { organizationId };
  if (where === undefined || where === null) {
    return orgClause;
  }
  if (typeof where !== "object") {
    return { AND: [where, orgClause] };
  }
  return { AND: [where, orgClause] };
}

function injectWhere(
  args: Record<string, unknown> | undefined,
  organizationId: string
): Record<string, unknown> {
  if (!args) {
    return { where: { organizationId } };
  }
  const next = { ...args };
  if ("where" in next && next.where !== undefined) {
    next.where = mergeWhere(
      next.where as Record<string, unknown> | undefined,
      organizationId
    );
  } else {
    next.where = { organizationId };
  }
  return next;
}

/**
 * Registra el middleware en la instancia principal de PrismaClient.
 */
export function registerOrganizationScopeMiddleware(client: PrismaClient): void {
  client.$use(async (params, next) => {
    const model = params.model;
    if (!model || !ORGANIZATION_SCOPED_MODELS.has(model)) {
      return next(params);
    }
    if (!ENFORCED_ACTIONS.has(params.action)) {
      return next(params);
    }

    const scope = getOrganizationScope();

    if (scope?.bypass) {
      return next(params);
    }

    if (!scope || !scope.organizationId) {
      throw new OrganizationContextRequiredError(
        `[Prisma] ${model}.${params.action} requiere contexto de organización activo. ` +
          `Usa runWithOrganizationContext o runWithBypassOrganizationScope.`
      );
    }

    const orgId = scope.organizationId;

    if (UNIQUE_WHERE_ACTIONS.has(params.action)) {
      return next(params);
    }

    if (!ACTIONS_WITH_INJECTED_ORG_WHERE.has(params.action)) {
      return next(params);
    }

    const args = params.args as Record<string, unknown> | undefined;
    if (!args) {
      params.args = { where: { organizationId: orgId } } as typeof params.args;
      return next(params);
    }

    const patched = injectWhere(args, orgId);
    params.args = patched as typeof params.args;
    return next(params);
  });
}
