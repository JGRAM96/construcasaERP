/**
 * Seed RolePermission table with default permissions for admin, residente, compras.
 * Run: npx ts-node src/scripts/seedRolePermissions.ts
 *
 * Uses upsert on (role, resource) so every resource gets a full row (no partial lists).
 * Keep RESOURCES in sync with backend/src/modules/permissions/permissions.service.ts
 */

import "dotenv/config";
import { prisma } from "../core/db/prisma";

type PermissionFlags = {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
};

const ROLES = ["admin", "residente", "compras"] as const;

/** Same resources as permissions.service.ts — all roles must have a row per resource */
const RESOURCES = [
  "workers",
  "payroll",
  "attendance",
  "orders",
  "projects",
  "subcontracts",
  "estimations",
  "reports",
  "contracts",
  "materials",
  "organization",
  "financial",
  "worker_documents",
] as const;

/** Admin: all flags true por recurso salvo excepciones explícitas abajo. */
const FULL_ACCESS: PermissionFlags = {
  canView: true,
  canCreate: true,
  canEdit: true,
  canDelete: true,
  canApprove: true,
};

/**
 * Catálogo de materiales (p. ej. GET /materials/search): solo lectura para admin, residente y compras.
 * Evita 403 en autocompletado de pedidos por flags demasiado restrictivos.
 */
const MATERIALS_CATALOG_VIEW_ONLY: PermissionFlags = {
  canView: true,
  canCreate: false,
  canEdit: false,
  canDelete: false,
  canApprove: false,
};

const PERMISSION_MATRIX = {
  admin: Object.fromEntries(
    RESOURCES.map((resource) => [
      resource,
      resource === "materials" ? { ...MATERIALS_CATALOG_VIEW_ONLY } : { ...FULL_ACCESS },
    ])
  ) as Record<(typeof RESOURCES)[number], PermissionFlags>,
  residente: {
    workers: {
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: false,
      canApprove: false,
    },
    payroll: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    attendance: {
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: false,
      canApprove: false,
    },
    orders: {
      canView: true,
      canCreate: true,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    projects: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    subcontracts: {
      canView: true,
      canCreate: true,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    estimations: {
      canView: true,
      canCreate: true,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    reports: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    contracts: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    materials: { ...MATERIALS_CATALOG_VIEW_ONLY },
    organization: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    financial: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    worker_documents: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
  },
  compras: {
    workers: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    payroll: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    attendance: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    orders: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: true,
    },
    projects: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    subcontracts: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    estimations: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    reports: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    contracts: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    materials: { ...MATERIALS_CATALOG_VIEW_ONLY },
    organization: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    financial: {
      canView: true,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
    worker_documents: {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canApprove: false,
    },
  },
} satisfies Record<
  (typeof ROLES)[number],
  Record<(typeof RESOURCES)[number], PermissionFlags>
>;

async function seedRolePermissions(): Promise<void> {
  console.log("[seedRolePermissions] Starting RolePermission seed...\n");
  console.log(
    `[seedRolePermissions] Resources (${RESOURCES.length}): ${RESOURCES.join(", ")}\n`
  );

  let created = 0;
  let updated = 0;

  for (const role of ROLES) {
    console.log(`[seedRolePermissions] Role: ${role}`);

    for (const resource of RESOURCES) {
      const flags = PERMISSION_MATRIX[role][resource];

      const existing = await prisma.rolePermission.findFirst({
        where: { role, resource, organizationId: null },
      });

      if (existing) {
        await prisma.rolePermission.update({
          where: { id: existing.id },
          data: {
            canView: flags.canView,
            canCreate: flags.canCreate,
            canEdit: flags.canEdit,
            canDelete: flags.canDelete,
            canApprove: flags.canApprove,
          },
        });
        updated++;
        console.log(`  - ${resource}: upserted (updated)`);
      } else {
        await prisma.rolePermission.create({
          data: {
            organizationId: null,
            role,
            resource,
            ...flags,
          },
        });
        created++;
        console.log(`  - ${resource}: upserted (created)`);
      }
    }
    console.log("");
  }

  console.log(`[seedRolePermissions] Done. Created: ${created}, Updated: ${updated}`);
}

seedRolePermissions()
  .catch((err) => {
    console.error("[seedRolePermissions] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
