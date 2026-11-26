/**
 * Contexto de organización por petición (AsyncLocalStorage).
 * El middleware de Prisma inyecta `organizationId` en consultas multi-tenant.
 */

import { AsyncLocalStorage } from "async_hooks";
import type { Response } from "express";

export type OrganizationScopeStore = {
  /** UUID de la organización activa */
  organizationId: string;
  /** Si true, no se inyecta ni exige organizationId (bootstrap, seeds, invitaciones, etc.) */
  bypass: boolean;
};

const storage = new AsyncLocalStorage<OrganizationScopeStore>();

export function getOrganizationScope(): OrganizationScopeStore | undefined {
  return storage.getStore();
}

/**
 * Ejecuta `fn` con una organización activa.
 * Debe usarse con `await` si `fn` es async (casi siempre en Prisma).
 */
export async function runWithOrganizationContext<T>(
  organizationId: string,
  fn: () => T | Promise<T>
): Promise<T> {
  return await storage.run({ organizationId, bypass: false }, async () =>
    Promise.resolve(fn())
  );
}

/**
 * Consultas que no deben filtrarse por org (listar membresías del usuario, crear org, invitaciones sin header, etc.).
 * Debe usarse con `await` si `fn` devuelve una Promise.
 */
export async function runWithBypassOrganizationScope<T>(
  fn: () => T | Promise<T>
): Promise<T> {
  return await storage.run({ organizationId: "", bypass: true }, async () =>
    Promise.resolve(fn())
  );
}

/**
 * Express: mantiene el ALS de organización durante todo el ciclo de la petición (handlers async incluidos).
 * Sin esto, `storage.run(() => next())` termina antes de que corran los `await` de rutas y se pierde el contexto.
 */
export async function continueWithOrganizationContextForRequest(
  organizationId: string,
  res: Response,
  next: () => void
): Promise<void> {
  await storage.run({ organizationId, bypass: false }, async () => {
    if (
      process.env.NODE_ENV !== "production" &&
      process.env.NODE_ENV !== "test"
    ) {
      console.log("[ORG CONTEXT]", getOrganizationScope());
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      res.once("finish", done);
      res.once("close", done);
      try {
        next();
      } catch (err) {
        settled = true;
        res.removeListener("finish", done);
        res.removeListener("close", done);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  });
}

export class OrganizationContextRequiredError extends Error {
  constructor(
    message = "Se requiere contexto de organización (organizationId) para esta operación en base de datos."
  ) {
    super(message);
    this.name = "OrganizationContextRequiredError";
  }
}
