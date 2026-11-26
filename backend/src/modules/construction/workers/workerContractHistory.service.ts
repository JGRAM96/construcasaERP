/**
 * Registro en historial `WorkerContract` (perfil trabajador / listados).
 */

import type { Prisma } from '@prisma/client';
import { prisma } from '../../../core/db/prisma';

export async function recordWorkerContractHistory(
  params: {
    workerId: string;
    projectId: string;
    templateId: string | null;
    pdfUrl: string;
  },
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<void> {
  await db.workerContract.create({
    data: {
      workerId: params.workerId,
      projectId: params.projectId,
      templateId: params.templateId,
      pdfUrl: params.pdfUrl,
    },
  });
}
