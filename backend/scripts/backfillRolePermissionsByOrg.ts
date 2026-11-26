/**
 * Backfill: copia cada fila global de `role_permissions` (organization_id NULL)
 * hacia una fila por organización existente, sin duplicar (upsert por unique compuesto).
 *
 * Ejecutar desde la raíz del backend:
 *   npx ts-node scripts/backfillRolePermissionsByOrg.ts
 *
 * Requiere `DATABASE_URL` en `.env` (o entorno).
 */

import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({ log: ["error"] });

async function main(): Promise<void> {
  const organizations = await prisma.organization.findMany({
    select: { id: true, name: true },
    orderBy: { createdAt: "asc" },
  });

  const globals = await prisma.rolePermission.findMany({
    where: { organizationId: null },
    orderBy: [{ role: "asc" }, { resource: "asc" }],
  });

  console.log(
    `[backfillRolePermissionsByOrg] Organizaciones: ${organizations.length}, permisos globales: ${globals.length}`
  );

  if (globals.length === 0) {
    console.warn(
      "[backfillRolePermissionsByOrg] No hay filas globales (organizationId = null). Nada que copiar."
    );
    return;
  }

  if (organizations.length === 0) {
    console.warn("[backfillRolePermissionsByOrg] No hay organizaciones.");
    return;
  }

  let upserted = 0;

  for (const org of organizations) {
    for (const g of globals) {
      await prisma.rolePermission.upsert({
        where: {
          organizationId_role_resource: {
            organizationId: org.id,
            role: g.role,
            resource: g.resource,
          },
        },
        create: {
          organizationId: org.id,
          role: g.role,
          resource: g.resource,
          canView: g.canView,
          canCreate: g.canCreate,
          canEdit: g.canEdit,
          canDelete: g.canDelete,
          canApprove: g.canApprove,
        },
        update: {
          canView: g.canView,
          canCreate: g.canCreate,
          canEdit: g.canEdit,
          canDelete: g.canDelete,
          canApprove: g.canApprove,
        },
      });
      upserted += 1;
    }
    console.log(
      `[backfillRolePermissionsByOrg] Org "${org.name}" (${org.id}): ${globals.length} filas procesadas (upsert)`
    );
  }

  console.log(
    `[backfillRolePermissionsByOrg] Listo. Total upserts ejecutados: ${upserted} (= orgs × globales; idempotente).`
  );
}

main()
  .catch((err) => {
    console.error("[backfillRolePermissionsByOrg] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
