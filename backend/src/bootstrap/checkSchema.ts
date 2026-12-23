/**
 * Comprueba que la base tenga todas las tablas y columnas que espera Prisma.
 * No crea ni repara nada: si falta algo, lanza un error que dice qué falta.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "../core/db/prisma";
import { runSystemRawQueryAsync } from "../core/db/rawSqlScope";

export async function checkDatabaseSchema(): Promise<void> {
  // Metadatos de catálogo (sin datos de tenant)
  const rows = await runSystemRawQueryAsync(async () => {
    return prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name::text AS table_name, column_name::text AS column_name
      FROM information_schema.columns
      WHERE table_schema = current_schema()`;
  });
  const existing = new Set(rows.map((r) => `${r.table_name}.${r.column_name}`));

  const missing = Prisma.dmmf.datamodel.models.flatMap((model) =>
    model.fields
      .filter((field) => field.kind !== "object")
      .map((field) => `${model.dbName ?? model.name}.${field.dbName ?? field.name}`)
      .filter((column) => !existing.has(column))
  );

  if (missing.length > 0) {
    const shown = missing.slice(0, 10).join(", ");
    const rest = missing.length > 10 ? ` y ${missing.length - 10} más` : "";
    throw new Error(
      `La base no coincide con schema.prisma. Falta: ${shown}${rest}. Ejecuta "prisma migrate deploy".`
    );
  }
}
