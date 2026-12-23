/**
 * Workers Service
 * Handles database operations for construction workers.
 * Workers belong to organizations; assignment to projects via WorkerProject.
 */

import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { WorkerDocumentType } from '@prisma/client';
import { saveFile, removeFile, buildStoredUrl, parseStoredUrl } from '../../../core/storage/localStorage.service';
import { isPathOwnedByOrganization } from '../../../core/storage/storageSignedUrl.service';
import { detectUploadKind, UploadKind } from '../../../core/storage/fileTypes';

const WORKER_DOCS_BUCKET = 'contracts';

/**
 * Elimina un archivo anterior si la URL guardada es del bucket de documentos y de la misma
 * organización (la URL puede venir del cliente: no debe borrar archivos ajenos).
 * No lanza; solo registra advertencia si falla (evita bloquear el flujo principal).
 */
async function tryRemoveContractsStorageObjectByUrl(
  storedUrl: string | null | undefined,
  organizationId: string
): Promise<void> {
  const parsed = parseStoredUrl(storedUrl);
  if (!parsed || parsed.bucket !== WORKER_DOCS_BUCKET) return;
  if (!isPathOwnedByOrganization(parsed.path, organizationId)) return;
  const { error } = await removeFile(WORKER_DOCS_BUCKET, parsed.path);
  if (error) {
    console.warn(
      '[upsertWorkerDocument] No se pudo eliminar archivo anterior en storage:',
      error.message,
      parsed.path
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

/** Tipo real del archivo por su contenido; rechaza lo que no sea PDF o imagen. */
function requireDocumentKind(buffer: Buffer): UploadKind {
  const kind = detectUploadKind(buffer);
  if (!kind) {
    // Los controladores responden 400 cuando el mensaje menciona "10MB".
    throw new Error('Archivo no admitido: debe ser PDF, JPG, PNG, GIF o WEBP de máximo 10MB');
  }
  return kind;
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
    const buffer = Buffer.from(newFileBase64, 'base64');
    const ext = requireDocumentKind(buffer);
    await tryRemoveContractsStorageObjectByUrl(existing?.fileUrl ?? null, organizationId);

    const fileName = `${organizationId}/workers/${workerId}/${documentType}-${Date.now()}.${ext}`;
    const { error: uploadError } = await saveFile(WORKER_DOCS_BUCKET, fileName, buffer, {
      upsert: false,
    });

    if (uploadError) {
      throw new Error(uploadError.message);
    }
    fileTrimmed = buildStoredUrl(WORKER_DOCS_BUCKET, fileName);
  } else {
    const nextUrl = fileTrimmed;
    const prevUrl = existing?.fileUrl ?? null;
    if (nextUrl != null && prevUrl != null && nextUrl !== prevUrl) {
      await tryRemoveContractsStorageObjectByUrl(prevUrl, organizationId);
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

  const buffer = Buffer.from(trimmed, 'base64');
  const ext = requireDocumentKind(buffer);
  await tryRemoveContractsStorageObjectByUrl(wc.signedFileUrl, organizationId);

  const fileName = `${organizationId}/workers/${workerId}/contracts/${contractId}-signed-${Date.now()}.${ext}`;
  const { error: uploadError } = await saveFile(WORKER_DOCS_BUCKET, fileName, buffer, {
    upsert: false,
  });

  if (uploadError) {
    throw new Error(uploadError.message);
  }
  const signedFileUrl = buildStoredUrl(WORKER_DOCS_BUCKET, fileName);

  await prisma.workerContract.update({
    where: { id: contractId },
    data: { signedFileUrl },
  });

  return { id: contractId, signedFileUrl };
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
