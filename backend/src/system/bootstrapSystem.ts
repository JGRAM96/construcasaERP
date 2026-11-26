/**
 * Bootstrap del sistema - Verifica y repara el schema de Supabase.
 * Ejecuta seed si las tablas críticas están vacías.
 */

import { prisma } from "../core/db/prisma";
import { devVerbose, logAppError, logStartupInfo } from "../core/logging/logger";
import { checkDatabaseSchema } from "../bootstrap/checkSchema";
import { runSystemRawQueryAsync } from "../core/db/rawSqlScope";
import { INTERNAL_MODE } from "../core/config/internalMode";

const STRIPE_PRICE_ENV_KEYS = [
  "STRIPE_PRICE_BASIC",
  "STRIPE_PRICE_PRO",
  "STRIPE_PRICE_ENTERPRISE",
] as const;

const STRIPE_PRICE_YEARLY_ENV_KEYS = [
  "STRIPE_PRICE_BASIC_YEARLY",
  "STRIPE_PRICE_PRO_YEARLY",
  "STRIPE_PRICE_ENTERPRISE_YEARLY",
] as const;

function warnMissingStripePriceIds(): void {
  if (INTERNAL_MODE) return;
  for (const key of STRIPE_PRICE_ENV_KEYS) {
    const v = process.env[key]?.trim();
    if (!v) {
      console.warn(
        `[BOOTSTRAP] ${key} no está configurada o está vacía — los webhooks de Stripe no podrán mapear price_id a plan.`
      );
    }
  }
  for (const key of STRIPE_PRICE_YEARLY_ENV_KEYS) {
    const v = process.env[key]?.trim();
    if (!v) {
      console.warn(
        `[BOOTSTRAP] ${key} vacía — el checkout anual para ese tier fallará hasta configurarla.`
      );
    }
  }
}

const TABLES_TO_REPAIR = [
  "clauses",
  "contract_archetypes",
  "clause_variables",
  "contract_templates_laboral",
  "material_catalog",
] as const;

async function checkColumnExists(
  tableName: string,
  columnName: string
): Promise<boolean> {
  try {
    return await runSystemRawQueryAsync(async () => {
      const result = await prisma.$queryRawUnsafe<
        { column_name: string }[]
      >(
        `SELECT column_name
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = $1
           AND column_name = $2`,
        tableName,
        columnName
      );
      return Array.isArray(result) && result.length > 0;
    });
  } catch {
    return false;
  }
}

async function addCreatedAtIfMissing(
  tableName: string
): Promise<boolean> {
  try {
    const exists = await checkColumnExists(tableName, "created_at");
    if (exists) return false;

    await runSystemRawQueryAsync(async () => {
      await prisma.$executeRawUnsafe(`
      ALTER TABLE "${tableName}"
      ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now()
    `);
    });
    return true;
  } catch (err) {
    logAppError(`bootstrap.repair.${tableName}`, err);
    return false;
  }
}

async function repairSchema(): Promise<void> {
  for (const table of TABLES_TO_REPAIR) {
    const repaired = await addCreatedAtIfMissing(table);
    if (repaired) {
      devVerbose(`[BOOTSTRAP] Repaired: added created_at to ${table}`);
    }
  }
}

async function runSystemSeed(): Promise<void> {
  const { seedSystem } = await import("./seeds/importSystemData");
  await seedSystem(prisma);
}

export async function bootstrapSystem(): Promise<void> {
  try {
    warnMissingStripePriceIds();

    await checkDatabaseSchema();
    logStartupInfo("[BOOTSTRAP] Checking schema");

    const hasClausesColumn = await checkColumnExists("clauses", "created_at");
    if (!hasClausesColumn) {
      devVerbose("[BOOTSTRAP] Repairing missing columns");
      await repairSchema();
    } else {
      await repairSchema();
    }

    const clauseCount = await prisma.clause.count();
    if (clauseCount === 0) {
      devVerbose("[BOOTSTRAP] Running system seed (tables empty)");
      await runSystemSeed();
    }

    logStartupInfo("[BOOTSTRAP] System ready");
  } catch (err) {
    logAppError("bootstrap.system", err);
  }
}
