/**
 * Regla única para crear organizaciones: solo INITIAL_ADMIN_EMAIL, o cualquiera que haya
 * entrado si todavía no existe ninguna.
 */

import type { Prisma } from "@prisma/client";
import { isInitialAdminEmail } from "../auth/authConfig";
import { lockForTransaction } from "../auth/accessUser.service";
import { LEGACY_CONTRACTS_ORGANIZATION_ID } from "./legacyContracts.constants";

/**
 * Toma el candado de creación (evita organizaciones duplicadas por peticiones simultáneas)
 * y cuenta las que hay, sin la organización técnica de contratos históricos.
 */
export async function lockAndCountOrganizations(
  tx: Prisma.TransactionClient
): Promise<number> {
  await lockForTransaction(tx, "organization-creation");
  return tx.organization.count({
    where: { id: { not: LEGACY_CONTRACTS_ORGANIZATION_ID } },
  });
}

export function mayCreateOrganization(
  email: string | null | undefined,
  existingOrganizations: number
): boolean {
  return existingOrganizations === 0 || isInitialAdminEmail(email);
}
