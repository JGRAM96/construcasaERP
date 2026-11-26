/**
 * Persistencia de contratos y subida a Supabase Storage
 */

import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import archiver from 'archiver';
import { Writable } from 'stream';
import { prisma } from '../../../core/db/prisma';
import { recordWorkerContractHistory } from '../../construction/workers/workerContractHistory.service';
import { supabase } from '../../../core/supabase/client';
import { pdfService } from '../../pdf/services/pdf.service';
import { logAppInfo } from '../../../core/logging/logger';

const CONTRACTS_BUCKET = 'contracts';

/**
 * Genera un contractId legible secuencial: CO-{YEAR}-{NNNN} por organización.
 */
export async function generateSequentialContractId(organizationId: string): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `CO-${year}-`;
  const existing = await prisma.contract.findMany({
    where: {
      contractId: { startsWith: prefix },
      organizationId,
    },
    select: { contractId: true },
  });
  const numbers = existing
    .map((c) => parseInt(c.contractId.replace(prefix, ''), 10))
    .filter((n) => !isNaN(n));
  const nextNum = numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

export type UploadContractPdfParams = {
  /** Carpeta lógica (organizationId o userId si no hay org) */
  pathPrefix: string;
  /** Nombre del archivo, ej. CO-2026-0001.pdf */
  fileName: string;
  pdfBuffer: Buffer;
};

export type UploadContractPdfResult = {
  publicUrl: string;
  storagePath: string;
};

/**
 * Sube un PDF al bucket `contracts` y devuelve la URL pública.
 */
export async function uploadContractPdfToStorage(
  params: UploadContractPdfParams
): Promise<UploadContractPdfResult> {
  const storagePath = `${params.pathPrefix}/${params.fileName}`;
  const { error } = await supabase.storage.from(CONTRACTS_BUCKET).upload(storagePath, params.pdfBuffer, {
    contentType: 'application/pdf',
    upsert: true,
  });

  if (error) {
    throw new Error(`Error al subir PDF: ${error.message}`);
  }

  const { data: urlData } = supabase.storage.from(CONTRACTS_BUCKET).getPublicUrl(storagePath);
  return {
    publicUrl: urlData.publicUrl,
    storagePath,
  };
}

export type BulkContractRowInput = {
  workerId: string;
  contractType: string;
  contractText: string;
  formData: Record<string, unknown>;
};

/** Segmento seguro para nombres de archivo (tipo de contrato o nombre de trabajador). */
export function sanitizeFileNameSegment(value: string): string {
  const s = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 80);
  return s || 'contrato';
}

/** Nombre sugerido en ZIP/descarga: {tipoContrato}_{nombreTrabajador}.pdf */
export function sanitizeContractDownloadFileName(contractType: string, workerName: string): string {
  return `${sanitizeFileNameSegment(contractType)}_${sanitizeFileNameSegment(workerName)}.pdf`;
}

/**
 * Comprime PDFs en un ZIP en memoria.
 * Cada entrada usa `name` (p. ej. laboral_indefinido_Juan_Perez.pdf).
 */
export function buildContractsZipBuffer(
  entries: Array<{ name: string; buffer: Buffer }>
): Promise<Buffer> {
  if (entries.length === 0) {
    return Promise.reject(new Error('No PDF entries to zip'));
  }
  return new Promise((resolve, reject) => {
    const archive = archiver('zip', { zlib: { level: 9 } });
    const chunks: Buffer[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _enc, cb) {
        chunks.push(chunk);
        cb();
      },
    });
    archive.on('error', reject);
    sink.on('finish', () => resolve(Buffer.concat(chunks)));
    archive.pipe(sink);
    for (const e of entries) {
      archive.append(e.buffer, { name: e.name });
    }
    void archive.finalize();
  });
}

export type BulkLaborPreparedRow = {
  workerId: string;
  workerName: string;
  contractType: string;
  contractText: string;
  formData: Record<string, unknown>;
  /** true = HTML ya armado (plantilla custom); false = texto ensamblado (markdown → HTML). */
  rawHtml: boolean;
};

export type BulkLaborPdfResult = {
  workerId: string;
  contractType: string;
  contractId: string;
  pdfPath: string;
  /** `null` cuando el resultado viene de idempotencia (mismo contrato reutilizado). */
  pdfBuffer: Buffer | null;
  downloadFileName: string;
};

/**
 * Genera un PDF por trabajador, sube a `contracts/{organizationId}/{workerId}/{contractId}.pdf`
 * y crea un `Contract` por fila con `pdfPath` único por registro.
 * `contractId` (único en BD) es un UUID por fila para evitar colisiones en generación masiva
 * (el id secuencial CO-AAAA-NNNN no es seguro en ráfagas / carreras).
 */
export async function generateUploadAndPersistBulkLaborContracts(params: {
  user: { id: string; email?: string | null };
  organizationId: string;
  projectId: string;
  prepared: BulkLaborPreparedRow[];
}): Promise<BulkLaborPdfResult[]> {
  const { user, organizationId, projectId, prepared } = params;

  if (prepared.length === 0) {
    return [];
  }

  await prisma.user.upsert({
    where: { id: user.id },
    create: {
      id: user.id,
      email: user.email ?? '',
    },
    update: { email: user.email ?? '' },
  });

  const results: BulkLaborPdfResult[] = [];
  const idempotencyWindowStart = new Date(Date.now() - 10 * 60 * 1000);

  for (const row of prepared) {
    const formTemplateId =
      row.formData &&
      typeof row.formData['templateId'] === 'string' &&
      row.formData['templateId'].trim()
        ? row.formData['templateId'].trim()
        : null;

    const existingContract = await prisma.contract.findFirst({
      where: {
        organizationId,
        workerId: row.workerId,
        projectId,
        contractType: row.contractType,
        ...(formTemplateId
          ? {
              formData: {
                path: ['templateId'],
                equals: formTemplateId,
              },
            }
          : {}),
        createdAt: {
          gte: idempotencyWindowStart,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (existingContract) {
      logAppInfo('contracts.bulk', 'Bulk idempotency hit', {
        organizationId,
        workerId: row.workerId,
        projectId,
        contractType: row.contractType,
        contractId: existingContract.contractId,
      });

      results.push({
        workerId: row.workerId,
        contractType: row.contractType,
        contractId: existingContract.contractId,
        pdfPath: existingContract.pdfPath ?? '',
        pdfBuffer: null,
        downloadFileName: sanitizeContractDownloadFileName(
          row.contractType,
          row.workerName
        ),
      });

      continue;
    }

    const contractId = randomUUID();
    const pdfBuffer = await pdfService.generateSingleLaborContractPdf(row.contractText, {
      rawHtml: row.rawHtml,
    });
    const { publicUrl } = await uploadContractPdfToStorage({
      pathPrefix: `${organizationId}/${row.workerId}`,
      fileName: `${contractId}.pdf`,
      pdfBuffer,
    });
    if (!publicUrl?.trim()) {
      throw new Error('No se pudo obtener la URL pública del PDF en Supabase');
    }
    const pdfPath = publicUrl.trim();
    const downloadFileName = sanitizeContractDownloadFileName(row.contractType, row.workerName);

    await prisma.$transaction(async (tx) => {
      await tx.contract.create({
        data: {
          contractId,
          contractType: row.contractType,
          formData: row.formData as Prisma.InputJsonValue,
          contractText: row.contractText,
          pdfPath,
          userId: user.id,
          organizationId,
          workerId: row.workerId,
          projectId,
        },
      });
      const fd = row.formData as Record<string, unknown>;
      const tid =
        typeof fd.templateId === 'string' && fd.templateId.trim()
          ? fd.templateId.trim()
          : null;
      await recordWorkerContractHistory(
        {
          workerId: row.workerId,
          projectId,
          templateId: tid,
          pdfUrl: pdfPath,
        },
        tx
      );
    });

    results.push({
      workerId: row.workerId,
      contractType: row.contractType,
      contractId,
      pdfPath,
      pdfBuffer,
      downloadFileName,
    });
  }

  return results;
}

