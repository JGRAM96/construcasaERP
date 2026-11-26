/**
 * AsyncLocalStorage para autorizar $queryRaw / $executeRaw.
 * Por defecto las consultas raw están bloqueadas (ver prismaRawQueryGuard).
 */

import { AsyncLocalStorage } from "async_hooks";

export type RawSqlScope =
  | { scope: "system" }
  | { scope: "tenant"; organizationId: string };

const rawSqlScopeStorage = new AsyncLocalStorage<RawSqlScope>();

export function getRawSqlScope(): RawSqlScope | undefined {
  return rawSqlScopeStorage.getStore();
}

/**
 * Misma instancia de ALS: úsalo en el guard si necesitas getStore() explícito.
 */
export function getRawSqlStore(): RawSqlScope | undefined {
  return rawSqlScopeStorage.getStore();
}

/**
 * Consultas a catálogo del sistema: information_schema, pg_catalog, SELECT 1, ALTER DDL de bootstrap.
 * No exponer a handlers HTTP sin revisión.
 */
export function runSystemRawQuery<T>(fn: () => T): T {
  return rawSqlScopeStorage.run({ scope: "system" }, fn);
}

/**
 * Variante async (recomendada para `await prisma.$queryRaw`).
 * El callback se ejecuta y se espera completo dentro de `run()` para que el contexto ALS
 * acompañe a todo el await hacia el middleware de Prisma.
 */
export function runSystemRawQueryAsync<T>(fn: () => Promise<T>): Promise<T> {
  return rawSqlScopeStorage.run(
    { scope: "system" },
    async () => {
      return await fn();
    }
  );
}

/**
 * Consultas raw que deben filtrar por tenant. El llamador es responsable de incluir
 * `organization_id` / joins correctos en el SQL. Este helper solo exige `organizationId` en contexto.
 */
export function safeQueryRaw<T>(organizationId: string, fn: () => T): T {
  const id = organizationId?.trim();
  if (!id) {
    throw new SafeQueryRawError(
      "safeQueryRaw: organizationId es obligatorio para consultas raw multi-tenant."
    );
  }
  return rawSqlScopeStorage.run(
    { scope: "tenant", organizationId: id },
    fn
  );
}

/** Variante async para consultas raw con tenant. */
export async function safeQueryRawAsync<T>(
  organizationId: string,
  fn: () => Promise<T>
): Promise<T> {
  const id = organizationId?.trim();
  if (!id) {
    throw new SafeQueryRawError(
      "safeQueryRawAsync: organizationId es obligatorio para consultas raw multi-tenant."
    );
  }
  return rawSqlScopeStorage.run(
    { scope: "tenant", organizationId: id },
    async () => {
      return await fn();
    }
  );
}

export class SafeQueryRawError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SafeQueryRawError";
  }
}

export class RawSqlExecutionBlockedError extends Error {
  constructor(
    message = "Consulta SQL cruda bloqueada: usar runSystemRawQuery() (metadatos/DDL) o safeQueryRaw(orgId, fn) (datos de tenant)."
  ) {
    super(message);
    this.name = "RawSqlExecutionBlockedError";
  }
}
