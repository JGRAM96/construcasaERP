/**
 * Workers Service
 * Handles database operations for construction workers.
 * Workers belong to organizations; assignment to projects via WorkerProject.
 */

import { prisma } from '../../../core/db/prisma';
import { Decimal } from '@prisma/client/runtime/library';
import { WorkerDocumentType } from '@prisma/client';
import { saveFile, removeFile, buildStoredUrl, parseStoredUrl } from '../../../core/storage/localStorage.service';
import { detectUploadKind, MAX_UPLOAD_BYTES, UploadKind } from '../../../core/storage/fileTypes';

const WORKER_DOCS_BUCKET = 'contracts';

/** Error de validación de archivos: el controlador responde 400. */
export class WorkerFileError extends Error {}

/**
 * Elimina un archivo ya reemplazado, solo si está bajo la carpeta de ESE trabajador.
 * No lanza: en el peor caso queda un archivo huérfano.
 */
async function removeReplacedWorkerFile(
  storedUrl: string | null | undefined,
  organizationId: string,
  workerId: string
): Promise<void> {
  const parsed = parseStoredUrl(storedUrl);
  if (!parsed || parsed.bucket !== WORKER_DOCS_BUCKET) return;
  if (!parsed.path.startsWith(`${organizationId}/workers/${workerId}/`)) return;
  const { error } = await removeFile(WORKER_DOCS_BUCKET, parsed.path);
  if (error) {
    console.warn('[workers] No se pudo eliminar el archivo anterior:', error.message, parsed.path);
  }
}

/**
 * Guarda el archivo nuevo, actualiza la base y solo entonces quita el anterior.
 * Si algo falla, el anterior se conserva y el nuevo se limpia.
 */
async function replaceWorkerFile<T>(params: {
  organizationId: string;
  workerId: string;
  /** Ruta sin extensión, relativa a la carpeta del trabajador. */
  name: string;
  base64: string;
  previousUrl: string | null | undefined;
  persist: (storedUrl: string) => Promise<T>;
}): Promise<T> {
  const buffer = Buffer.from(params.base64, 'base64');
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new WorkerFileError('El archivo no debe superar 10 MB');
  }
  const ext = requireDocumentKind(buffer);
  const fileName = `${params.organizationId}/workers/${params.workerId}/${params.name}.${ext}`;
  const { error } = await saveFile(WORKER_DOCS_BUCKET, fileName, buffer, { upsert: false });
  if (error) {
    throw new Error(error.message);
  }

  let result: T;
  try {
    result = await params.persist(buildStoredUrl(WORKER_DOCS_BUCKET, fileName));
  } catch (e) {
    await removeFile(WORKER_DOCS_BUCKET, fileName);
    throw e;
  }
  await removeReplacedWorkerFile(params.previousUrl, params.organizationId, params.workerId);
  return result;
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
    throw new WorkerFileError('Archivo no admitido: debe ser PDF, JPG, PNG, GIF o WEBP');
  }
  return kind;
}

/**
 * Upserts a worker document (create or update by workerId + documentType).
 * El archivo anterior solo se quita después de guardar el nuevo y actualizar la base.
 * `fileUrl` del cliente solo se acepta si es exactamente el ya guardado.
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

  // Sin valor (null/undefined) se conserva lo guardado; "" borra el texto.
  const textTrimmed = data.textValue == null ? undefined : data.textValue.trim() || null;
  const previousUrl = existing?.fileUrl ?? null;
  const clientUrl = data.fileUrl?.trim() || null;
  if (clientUrl && clientUrl !== previousUrl) {
    throw new WorkerFileError('fileUrl no permitido: sube el archivo');
  }

  const persist = (fileUrl: string | undefined) =>
    prisma.workerDocument.upsert({
      where: {
        workerId_documentType: { workerId, documentType: docType },
      },
      create: {
        workerId,
        documentType: docType,
        textValue: textTrimmed ?? null,
        fileUrl: fileUrl ?? null,
      },
      update: {
        textValue: textTrimmed,
        fileUrl,
      },
      select: {
        id: true,
        documentType: true,
        textValue: true,
        fileUrl: true,
        createdAt: true,
      },
    });

  const newFileBase64 = data.fileBase64?.trim();
  if (!newFileBase64) return persist(undefined);

  return replaceWorkerFile({
    organizationId,
    workerId,
    name: `${documentType}-${Date.now()}`,
    base64: newFileBase64,
    previousUrl,
    persist,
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
    throw new WorkerFileError('fileBase64 es requerido');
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

  return replaceWorkerFile({
    organizationId,
    workerId,
    name: `contracts/${contractId}-signed-${Date.now()}`,
    base64: trimmed,
    previousUrl: wc.signedFileUrl,
    persist: async (signedFileUrl) => {
      await prisma.workerContract.update({
        where: { id: contractId },
        data: { signedFileUrl },
      });
      return { id: contractId, signedFileUrl };
    },
  });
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
