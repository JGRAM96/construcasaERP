/**
 * Database schema verification.
 * Checks that critical tables and enums exist at startup.
 * Does NOT create missing objects - only logs errors.
 */

import { prisma } from "../core/db/prisma";
import { runSystemRawQueryAsync } from "../core/db/rawSqlScope";
import { logAppError, logAppWarn } from "../core/logging/logger";

const CRITICAL_TABLES = [
  "worker_documents",
  "material_order_items",
  "material_purchases",
] as const;

export async function checkDatabaseSchema(): Promise<void> {
  try {
    await runSystemRawQueryAsync(async () => {
      // Metadatos de catálogo (sin datos de tenant)
      for (const tableName of CRITICAL_TABLES) {
        const result = await prisma.$queryRaw<
          { tablename: string }[]
        >`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ${tableName}`;
        if (!result || result.length === 0) {
          logAppWarn("bootstrap.schema", "missing_table", { tableName });
        }
      }

      const enumResult = await prisma.$queryRaw<
        { typname: string }[]
      >`SELECT t.typname FROM pg_type t JOIN pg_namespace n ON t.typnamespace = n.oid WHERE n.nspname = 'public' AND t.typname = 'WorkerDocumentType' AND t.typtype = 'e'`;
      if (!enumResult || enumResult.length === 0) {
        logAppWarn("bootstrap.schema", "missing_enum_WorkerDocumentType", {});
      }
    });
  } catch (err) {
    logAppError("bootstrap.schemaCheck", err);
  }
}
