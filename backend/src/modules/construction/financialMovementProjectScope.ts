import type { Prisma, PrismaClient } from "@prisma/client";
import { dataGuardLog } from "./dataGuardLog";

export class FinancialMovementProjectOrgMismatchError extends Error {
  constructor(
    message = "El proyecto no existe o la organización no coincide con el proyecto"
  ) {
    super(message);
    this.name = "FinancialMovementProjectOrgMismatchError";
  }
}

type DbClient = Prisma.TransactionClient | PrismaClient;

/**
 * Valida que `projectId` y `organizationId` correspondan al mismo proyecto.
 * Útil cuando ambos valores vienen de capas distintas (JWT + body).
 */
export async function assertFinancialMovementProjectScope(
  db: DbClient,
  projectId: string,
  organizationId: string
): Promise<{ projectId: string; organizationId: string }> {
  const project = await db.project.findFirst({
    where: { id: projectId, organizationId },
    select: { id: true, organizationId: true },
  });
  if (!project) {
    dataGuardLog("financial", {
      projectId,
      organizationId,
      valid: false,
      reason: "project_org_mismatch_or_missing",
    });
    throw new FinancialMovementProjectOrgMismatchError();
  }
  dataGuardLog("financial", {
    projectId: project.id,
    organizationId: project.organizationId,
    valid: true,
  });
  return { projectId: project.id, organizationId: project.organizationId };
}

/**
 * Toma siempre `organizationId` del proyecto ya cargado (fuente de verdad para `financial_movements`).
 */
export function financialMovementKeysFromProject(project: {
  id: string;
  organizationId: string;
}): { projectId: string; organizationId: string } {
  return { projectId: project.id, organizationId: project.organizationId };
}
