/**
 * Arranque del sistema: comprueba que la base tenga el esquema completo y
 * carga los catálogos que falten. Idempotente: repetirlo no cambia nada.
 *
 * El esquema lo crean las migraciones (`prisma migrate deploy`), no este archivo.
 */

import { prisma } from "../core/db/prisma";
import { logAppWarn, logStartupInfo } from "../core/logging/logger";
import { checkDatabaseSchema } from "../bootstrap/checkSchema";
import { seedSystem } from "./seeds/importSystemData";

/** Lanza si el esquema está incompleto o falta un catálogo; quien llama decide qué hacer. */
export async function bootstrapSystem(): Promise<void> {
  logStartupInfo("[BOOTSTRAP] Checking schema");
  await checkDatabaseSchema();

  const results = await seedSystem(prisma, "missing");
  for (const r of results) {
    if (r.written > 0) {
      logStartupInfo(`[BOOTSTRAP] ${r.table}: +${r.written} (${r.file})`);
    }
    if (r.written > 0 && (r.skipped > 0 || r.repeated > 0)) {
      logAppWarn("bootstrap.seed", "Filas del CSV que no se cargaron", {
        file: r.file,
        sinClave: r.skipped,
        repetidas: r.repeated,
      });
    }
  }

  logStartupInfo("[BOOTSTRAP] System ready");
}
