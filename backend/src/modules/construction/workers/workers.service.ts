/**
 * Workers Service
 * Handles database operations for construction workers.
 * Workers belong to organizations; assignment to projects via WorkerProject.
 */

import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { WorkerDocumentType } from '@prisma/client';
import { supabase } from '../../../core/supabase/client';

const WORKER_DOCS_BUCKET = 'contracts';

/**
 * Obtiene la ruta del objeto dentro del bucket a partir de la URL pública de Supabase Storage.
 */
function extractContractsBucketObjectPath(
  publicUrl: string | null | undefined
): string | null {
  if (!publicUrl || typeof publicUrl !== 'string') return null;
  const marker = `/object/public/${WORKER_DOCS_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const path = publicUrl.slice(idx + marker.length).split('?')[0];
  return path ? decodeURIComponent(path) : null;
}

/**
 * Elimina un objeto en Storage si la URL pertenece al bucket de contratos/documentos.
 * No lanza; solo registra advertencia si falla (evita bloquear el flujo principal).
 */
async function tryRemoveContractsStorageObjectByUrl(
  publicUrl: string | null | undefined
): Promise<void> {
  const path = extractContractsBucketObjectPath(publicUrl);
  if (!path) return;
  const { error } = await supabase.storage.from(WORKER_DOCS_BUCKET).remove([path]);
  if (error) {
    console.warn(
      '[upsertWorkerDocument] No se pudo eliminar archivo anterior en storage:',
      error.message,
      path
    );
  }
}

export interface CreateWorkerInput {
  name: string;
  position: string;
  weeklySalary: number | string;
  rfc?: string;
  curp?: string;
  nss?: string;
  ineUrl?: string;
  taxCertificateUrl?: string;
  photoUrl?: string;
}

export interface UpdateWorkerInput {
  name?: string;
  position?: string;
  weeklySalary?: number | string;
  rfc?: string;
  curp?: string;
  nss?: string;
  ineUrl?: string;
  taxCertificateUrl?: string;
  photoUrl?: string;
}

/**
 * Verifies the project exists and belongs to the organization.
 */
export async function verifyProjectAccess(
  projectId: string,
  organizationId: string
): Promise<boolean> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true },
  });
  return !!project;
}

/**
 * Lists all workers assigned to a project.
 */
export async function listWorkersForProject(
  projectId: string,
  organizationId: string
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const workers = await prisma.worker.findMany({
    where: {
      organizationId,
      assignments: {
        some: { projectId },
      },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      position: true,
      weeklySalary: true,
      rfc: true,
      curp: true,
      nss: true,
      ineUrl: true,
      taxCertificateUrl: true,
      photoUrl: true,
      active: true,
      createdAt: true,
      documents: {
        where: {
          documentType: {
            in: [
              WorkerDocumentType.rfc,
              WorkerDocumentType.curp,
              WorkerDocumentType.nss,
              WorkerDocumentType.ine,
            ],
          },
        },
        select: { documentType: true, textValue: true, fileUrl: true },
      },
    },
  });
  return workers.map((w) => ({
    ...w,
    documents: mapDocumentsToTypeUrl(w.documents),
  }));
}

/**
 * Creates a worker in the organization and assigns to a project.
 */
export async function createWorker(
  projectId: string,
  organizationId: string,
  input: CreateWorkerInput
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const weeklySalary = new Decimal(
    typeof input.weeklySalary === 'string'
      ? parseFloat(input.weeklySalary) || 0
      : input.weeklySalary
  );

  const worker = await prisma.worker.create({
    data: {
      organizationId,
      name: input.name.trim(),
      position: input.position.trim(),
      weeklySalary,
      rfc: input.rfc?.trim() ?? null,
      curp: input.curp?.trim() ?? null,
      nss: input.nss?.trim() ?? null,
      ineUrl: input.ineUrl?.trim() ?? null,
      taxCertificateUrl: input.taxCertificateUrl?.trim() ?? null,
      photoUrl: input.photoUrl?.trim() ?? null,
    },
  });

  await prisma.workerProject.create({
    data: {
      workerId: worker.id,
      projectId,
    },
  });

  return prisma.worker.findFirst({
    where: { id: worker.id, organizationId },
    select: {
      id: true,
      name: true,
      position: true,
      weeklySalary: true,
      rfc: true,
      curp: true,
      nss: true,
      ineUrl: true,
      taxCertificateUrl: true,
      photoUrl: true,
      active: true,
      createdAt: true,
    },
  });
}

/**
 * Gets a worker by ID with full profile (assignments). Verifies org access.
 */
export async function getWorkerById(
  workerId: string,
  organizationId: string
) {
  const worker = await prisma.worker.findFirst({
    where: { id: workerId, organizationId },
    select: {
      id: true,
      name: true,
      position: true,
      weeklySalary: true,
      rfc: true,
      curp: true,
      nss: true,
      ineUrl: true,
      taxCertificateUrl: true,
      photoUrl: true,
      active: true,
      createdAt: true,
      assignments: {
        select: {
          projectId: true,
          assignedAt: true,
          project: {
            select: { id: true, name: true, clientName: true },
          },
        },
      },
      documents: {
        select: { documentType: true, fileUrl: true },
      },
    },
  });
  if (!worker) return null;
  return {
    ...worker,
    documents: mapDocumentsToTypeUrl(worker.documents),
  };
}

/**
 * Lists all workers in the organization (for assign dropdown).
 */
export async function listWorkersForOrganization(organizationId: string) {
  return prisma.worker.findMany({
    where: { organizationId, active: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      position: true,
      weeklySalary: true,
    },
  });
}

/**
 * Maps raw documents to { type, url } shape. Optionally includes textValue when present.
 */
function mapDocumentsToTypeUrl(
  docs: Array<{ documentType: string; fileUrl: string | null; textValue?: string | null }>
): Array<{ type: string; url: string | null; textValue?: string | null }> {
  return docs.map((d) => ({
    type: d.documentType,
    url: d.fileUrl,
    ...(d.textValue != null && { textValue: d.textValue }),
  }));
}

/**
 * Lists all workers in the organization with project assignments (for global list).
 */
export async function listWorkersForOrganizationWithProjects(organizationId: string) {
  const workers = await prisma.worker.findMany({
    where: { organizationId, active: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      position: true,
      weeklySalary: true,
      assignments: {
        select: {
          project: {
            select: { id: true, name: true },
          },
        },
      },
      documents: {
        select: { documentType: true, fileUrl: true },
      },
    },
  });
  return workers.map((w) => ({
    ...w,
    documents: mapDocumentsToTypeUrl(w.documents),
  }));
}

/**
 * Lists workers in the org who are NOT assigned to the given project.
 */
export async function listAvailableWorkersForProject(
  projectId: string,
  organizationId: string
) {
  const hasAccess = await verifyProjectAccess(projectId, organizationId);
  if (!hasAccess) return null;

  const assigned = await prisma.workerProject.findMany({
    where: { projectId },
    select: { workerId: true },
  });
  const assignedIds = assigned.map((a) => a.workerId);

  return prisma.worker.findMany({
    where: {
      organizationId,
      active: true,
      id: { notIn: assignedIds },
    },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      position: true,
      weeklySalary: true,
    },
  });
}

/**
 * Assigns an existing worker to a project (creates WorkerProject).
 */
export async function assignWorkerToProject(
  projectId: string,
  workerId: string,
  organizationId: string
) {
  const [projectAccess, worker] = await Promise.all([
    verifyProjectAccess(projectId, organizationId),
    prisma.worker.findFirst({
      where: { id: workerId, organizationId },
      select: { id: true },
    }),
  ]);

  if (!projectAccess || !worker) return null;

  const existing = await prisma.workerProject.findFirst({
    where: {
      workerId,
      projectId,
      worker: { organizationId },
      project: { organizationId },
    },
  });
  if (existing) return null; // already assigned

  await prisma.workerProject.create({
    data: { workerId, projectId },
  });

  return prisma.worker.findFirst({
    where: { id: workerId, organizationId },
    select: {
      id: true,
      name: true,
      position: true,
      weeklySalary: true,
      rfc: true,
      curp: true,
      nss: true,
      ineUrl: true,
      taxCertificateUrl: true,
      photoUrl: true,
      active: true,
      createdAt: true,
    },
  });
}

/**
 * Unassigns a worker from a project (deletes WorkerProject).
 */
export async function unassignWorkerFromProject(
  projectId: string,
  workerId: string,
  organizationId: string
) {
  const projectAccess = await verifyProjectAccess(projectId, organizationId);
  if (!projectAccess) return null;

  const assignment = await prisma.workerProject.findFirst({
    where: {
      workerId,
      projectId,
      worker: { organizationId },
    },
  });
  if (!assignment) return null;

  await prisma.workerProject.delete({
    where: {
      workerId_projectId: { workerId, projectId },
    },
  });
  return { success: true };
}

/**
 * Gets a worker by ID and verifies they belong to the organization
 * (and optionally are assigned to a project in the org).
 */
async function getWorkerWithOrganizationAccess(
  workerId: string,
  organizationId: string
) {
  return prisma.worker.findFirst({
    where: {
      id: workerId,
      organizationId,
    },
  });
}

/**
 * Updates a worker if they belong to the user's organization.
 */
export async function updateWorker(
  workerId: string,
  organizationId: string,
  input: UpdateWorkerInput
) {
  const worker = await getWorkerWithOrganizationAccess(workerId, organizationId);
  if (!worker) return null;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name.trim();
  if (input.position !== undefined) data.position = input.position.trim();
  if (input.rfc !== undefined) data.rfc = input.rfc?.trim() ?? null;
  if (input.curp !== undefined) data.curp = input.curp?.trim() ?? null;
  if (input.nss !== undefined) data.nss = input.nss?.trim() ?? null;
  if (input.ineUrl !== undefined) data.ineUrl = input.ineUrl?.trim() ?? null;
  if (input.taxCertificateUrl !== undefined)
    data.taxCertificateUrl = input.taxCertificateUrl?.trim() ?? null;
  if (input.photoUrl !== undefined) data.photoUrl = input.photoUrl?.trim() ?? null;
  if (input.weeklySalary !== undefined) {
    data.weeklySalary = new Decimal(
      typeof input.weeklySalary === 'string'
        ? parseFloat(input.weeklySalary) || 0
        : input.weeklySalary
    );
  }

  const up = await prisma.worker.updateMany({
    where: { id: workerId, organizationId },
    data,
  });
  if (up.count !== 1) return null;
  return prisma.worker.findFirst({
    where: { id: workerId, organizationId },
    select: {
      id: true,
      name: true,
      position: true,
      weeklySalary: true,
      rfc: true,
      curp: true,
      nss: true,
      ineUrl: true,
      taxCertificateUrl: true,
      photoUrl: true,
      active: true,
      createdAt: true,
    },
  });
}

function inferMimeFromBase64Prefix(fileBase64: string): {
  ext: string;
  contentType: string;
} {
  if (fileBase64.startsWith('/9j/')) {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }
  if (fileBase64.startsWith('iVBOR')) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (fileBase64.startsWith('R0lGOD')) {
    return { ext: 'gif', contentType: 'image/gif' };
  }
  if (fileBase64.startsWith('UklGR')) {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  if (fileBase64.startsWith('JVBERi')) {
    return { ext: 'pdf', contentType: 'application/pdf' };
  }
  return { ext: 'pdf', contentType: 'application/pdf' };
}

/**
 * Upserts a worker document (create or update by workerId + documentType).
 * Si hay archivo nuevo (`fileBase64` o `fileUrl` distinto al guardado), intenta borrar el anterior en Storage antes de subir/reemplazar (no falla si el borrado falla).
 */
export async function upsertWorkerDocument(
  workerId: string,
  organizationId: string,
  documentType: 'rfc' | 'curp' | 'nss' | 'ine',
  data: {
    textValue?: string | null;
    fileUrl?: string | null;
    /** Si viene, se sube a Storage tras intentar eliminar el archivo anterior. */
    fileBase64?: string | null;
  }
) {
  const worker = await prisma.worker.findFirst({
    where: { id: workerId, organizationId },
    select: { id: true },
  });
  if (!worker) return null;

  const docType = documentType as WorkerDocumentType;

  const existing = await prisma.workerDocument.findFirst({
    where: {
      workerId,
      documentType: docType,
      worker: { organizationId },
    },
    select: { fileUrl: true },
  });

  const textTrimmed = data.textValue?.trim() ?? null;
  let fileTrimmed: string | null = data.fileUrl?.trim() ?? null;

  const newFileBase64 = data.fileBase64?.trim();
  if (newFileBase64) {
    if (newFileBase64.length > 10 * 1024 * 1024) {
      throw new Error('El archivo no debe superar 10MB');
    }
    await tryRemoveContractsStorageObjectByUrl(existing?.fileUrl ?? null);

    const buffer = Buffer.from(newFileBase64, 'base64');
    const { ext, contentType } = inferMimeFromBase64Prefix(newFileBase64);
    const fileName = `${organizationId}/workers/${workerId}/${documentType}-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from(WORKER_DOCS_BUCKET)
      .upload(fileName, buffer, { contentType, upsert: false });

    if (uploadError) {
      throw new Error(uploadError.message);
    }
    const { data: urlData } = supabase.storage.from(WORKER_DOCS_BUCKET).getPublicUrl(fileName);
    fileTrimmed = urlData.publicUrl;
  } else {
    const nextUrl = fileTrimmed;
    const prevUrl = existing?.fileUrl ?? null;
    if (nextUrl != null && prevUrl != null && nextUrl !== prevUrl) {
      await tryRemoveContractsStorageObjectByUrl(prevUrl);
    }
  }

  return prisma.workerDocument.upsert({
    where: {
      workerId_documentType: { workerId, documentType: docType },
    },
    create: {
      workerId,
      documentType: docType,
      textValue: textTrimmed,
      fileUrl: fileTrimmed,
    },
    update: {
      textValue: textTrimmed,
      fileUrl: fileTrimmed,
    },
    select: {
      id: true,
      documentType: true,
      textValue: true,
      fileUrl: true,
      createdAt: true,
    },
  });
}

/**
 * Sube o reemplaza el contrato firmado (PDF o imagen) para un `WorkerContract` del trabajador.
 */
export async function uploadSignedWorkerContractFile(
  workerId: string,
  contractId: string,
  organizationId: string,
  fileBase64: string
): Promise<{ id: string; signedFileUrl: string } | null> {
  const trimmed = fileBase64.trim();
  if (!trimmed) {
    throw new Error('fileBase64 es requerido');
  }
  if (trimmed.length > 10 * 1024 * 1024) {
    throw new Error('El archivo no debe superar 10MB');
  }

  const wc = await prisma.workerContract.findFirst({
    where: {
      id: contractId,
      workerId,
      project: { organizationId },
    },
    select: { id: true, signedFileUrl: true },
  });
  if (!wc) return null;

  await tryRemoveContractsStorageObjectByUrl(wc.signedFileUrl);

  const buffer = Buffer.from(trimmed, 'base64');
  const { ext, contentType } = inferMimeFromBase64Prefix(trimmed);
  const fileName = `${organizationId}/workers/${workerId}/contracts/${contractId}-signed-${Date.now()}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from(WORKER_DOCS_BUCKET)
    .upload(fileName, buffer, { contentType, upsert: false });

  if (uploadError) {
    throw new Error(uploadError.message);
  }
  const { data: urlData } = supabase.storage
    .from(WORKER_DOCS_BUCKET)
    .getPublicUrl(fileName);

  await prisma.workerContract.update({
    where: { id: contractId },
    data: { signedFileUrl: urlData.publicUrl },
  });

  return { id: contractId, signedFileUrl: urlData.publicUrl };
}

/**
 * Deletes a worker if they belong to the user's organization.
 */
export async function deleteWorker(
  workerId: string,
  organizationId: string
) {
  const worker = await getWorkerWithOrganizationAccess(workerId, organizationId);
  if (!worker) return null;

  const del = await prisma.worker.deleteMany({
    where: { id: workerId, organizationId },
  });
  if (del.count !== 1) return null;
  return { success: true };
}
