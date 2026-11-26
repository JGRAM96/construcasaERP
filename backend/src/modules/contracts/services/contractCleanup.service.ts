/**
 * Limpieza de contratos antiguos por obra (reglas de negocio).
 * No invoca nada automáticamente: uso manual o cron futuro.
 */

import { supabase } from '../../../core/supabase/client';
import { parseSupabasePublicStorageUrl } from '../../../core/storage/storageSignedUrl.service';
import { logAppError, logAppWarn } from '../../../core/logging/logger';
import { prisma } from '../../../core/db/prisma';

const CONTRACTS_BUCKET = 'contracts';
const FORTY_DAYS_MS = 40 * 24 * 60 * 60 * 1000;

function isCreatedWithin40Days(createdAt: Date): boolean {
  return createdAt.getTime() >= Date.now() - FORTY_DAYS_MS;
}

function isContractToRemove(
  indexInGroup: number,
  createdAt: Date
): boolean {
  if (indexInGroup === 0) return false;
  if (indexInGroup === 1) return !isCreatedWithin40Days(createdAt);
  return true;
}

/**
 * Resuelve la clave de objeto bajo el bucket a partir de `Contract.pdfPath`
 * (URL pública de Supabase). Valida host y extrae `bucket` + `path` relativo.
 */
function getContractsBucketPath(
  organizationId: string,
  pdfPath: string | null | undefined
):
  | { ok: true; path: string }
  | { ok: false; reason: string } {
  if (!pdfPath?.trim()) {
    return { ok: false, reason: 'empty_pdfPath' };
  }
  const parsed = parseSupabasePublicStorageUrl(pdfPath.trim());
  if (!parsed) {
    return { ok: false, reason: 'parse_failed' };
  }
  if (parsed.bucket !== CONTRACTS_BUCKET) {
    return { ok: false, reason: `bucket_${parsed.bucket}` };
  }
  if (!parsed.path.startsWith(organizationId)) {
    return { ok: false, reason: 'path_not_org_scoped' };
  }
  return { ok: true, path: parsed.path };
}

export type CleanupOldContractsForProjectResult = {
  projectId: string;
  organizationId: string;
  /** Filas `Contract` eliminadas de BD. */
  deletedCount: number;
  /** Objetos eliminados de Storage (mismo conteo o menor si se omitió borrado). */
  storageRemovedCount: number;
  /** `pdfPath` inválido o no seguro: sin borrado en Storage (BD aún se limpia). */
  storageSkippedCount: number;
  /**
   * `remove` en Supabase falló: el registro se borró en BD pero pudo quedar
   * el PDF en storage (revisar logs y limpiar manualmente o job posterior).
   */
  orphanedFiles: number;
  errors: string[];
};

/**
 * Mantiene como máximo 2 contratos por trabajador y obra: el más reciente siempre
 * y el segundo solo si se creó hace menos de 40 días. Elimina el resto (DB + Storage).
 */
export async function cleanupOldContractsForProject(
  projectId: string,
  organizationId: string
): Promise<CleanupOldContractsForProjectResult> {
  const errors: string[] = [];
  let deletedCount = 0;
  let storageRemovedCount = 0;
  let storageSkippedCount = 0;
  let orphanedFiles = 0;

  const rows = await prisma.contract.findMany({
    where: {
      organizationId,
      projectId,
      workerId: { not: null },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      contractId: true,
      workerId: true,
      projectId: true,
      createdAt: true,
      pdfPath: true,
    },
  });

  const byWorker = new Map<string, typeof rows>();
  for (const r of rows) {
    const w = r.workerId;
    if (w == null) continue;
    if (!byWorker.has(w)) byWorker.set(w, []);
    byWorker.get(w)!.push(r);
  }

  for (const list of byWorker.values()) {
    list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  const toDelete: (typeof rows)[number][] = [];
  for (const list of byWorker.values()) {
    for (let i = 0; i < list.length; i++) {
      const row = list[i]!;
      if (isContractToRemove(i, row.createdAt)) {
        toDelete.push(row);
      }
    }
  }

  for (const contract of toDelete) {
    const workerId = contract.workerId!;

    const resolved = getContractsBucketPath(organizationId, contract.pdfPath);
    if (resolved.ok) {
      const { error } = await supabase.storage
        .from(CONTRACTS_BUCKET)
        .remove([resolved.path]);
      if (error) {
        const msg = `Storage remove falló: ${contract.contractId} path=${resolved.path} ${error.message}`;
        logAppError('contractCleanup', new Error('storage remove failed'), {
          contractId: contract.contractId,
          workerId,
          projectId,
          path: resolved.path,
          errorMessage: error.message,
        });
        errors.push(msg);
        orphanedFiles += 1;
      } else {
        storageRemovedCount += 1;
        logAppWarn('contractCleanup', 'storage removed', {
          contractId: contract.contractId,
          workerId,
          projectId,
          path: resolved.path,
        });
      }
    } else {
      storageSkippedCount += 1;
      logAppWarn('contractCleanup', 'storage delete skipped (invalid or not org-scoped)', {
        contractId: contract.contractId,
        workerId,
        projectId,
        reason: resolved.reason,
        pdfPath: contract.pdfPath ? '[set]' : '[null]',
      });
    }

    try {
      await prisma.contract.delete({ where: { id: contract.id } });
      deletedCount += 1;
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : 'delete Contract failed';
      logAppError('contractCleanup', e instanceof Error ? e : new Error(String(e)));
      errors.push(`prisma delete ${contract.contractId}: ${msg}`);
    }
  }

  const result: CleanupOldContractsForProjectResult = {
    projectId,
    organizationId,
    deletedCount,
    storageRemovedCount,
    storageSkippedCount,
    orphanedFiles,
    errors,
  };

  console.log(
    JSON.stringify({
      scope: 'contractCleanup',
      deletedCount: result.deletedCount,
      storageRemovedCount: result.storageRemovedCount,
      storageSkippedCount: result.storageSkippedCount,
      orphanedFiles: result.orphanedFiles,
      errorCount: result.errors.length,
    })
  );

  if (orphanedFiles > 0) {
    logAppError('contractCleanup', new Error('orphaned files detected'), {
      orphanedFiles,
      projectId,
      organizationId,
    });
  }

  return result;
}
