/**
 * Bloquea $queryRaw / $executeRaw salvo que se ejecuten dentro de
 * runSystemRawQuery o safeQueryRaw (ver rawSqlScope.ts).
 */

import type { PrismaClient } from "@prisma/client";
import {
  getRawSqlStore,
  RawSqlExecutionBlockedError,
  runSystemRawQuery,
  runSystemRawQueryAsync,
} from "./rawSqlScope";

export { runSystemRawQuery, runSystemRawQueryAsync };

const RAW_ACTIONS = new Set<string>(["queryRaw", "executeRaw"]);

export function registerRawQueryGuard(client: PrismaClient): void {
  client.$use(async (params, next) => {
    if (!RAW_ACTIONS.has(params.action)) {
      return next(params);
    }

    // Contexto ALS: mismo almacenamiento que runSystemRawQuery* / safeQueryRaw* (ver rawSqlScope)
    const store = getRawSqlStore();
    console.log("RAW SQL SCOPE:", store?.scope);

    if (store?.scope === "system" || store?.scope === "tenant") {
      return next(params);
    }

    throw new RawSqlExecutionBlockedError();
  });
}
