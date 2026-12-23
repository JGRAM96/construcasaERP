/**
 * Base en memoria para probar acceso sin el binario de Prisma.
 * Cada operación pasa por los middlewares reales (alcance por organización y bloqueo de SQL crudo)
 * y cede el turno, para que las peticiones simultáneas se intercalen de verdad.
 * NO sustituye una prueba con PostgreSQL: el candado y la unicidad aquí son simulados.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { randomUUID } from "crypto";
import { registerOrganizationScopeMiddleware } from "../../src/core/db/prismaOrganizationMiddleware";
import { registerRawQueryGuard } from "../../src/core/db/prismaRawQueryGuard";

type Row = Record<string, any>;
type Params = { model?: string; action: string; args: any };

export const db = {
  users: [] as Row[],
  organizations: [] as Row[],
  members: [] as Row[],
  invitations: [] as Row[],
};

export function resetDb(): void {
  db.users = [];
  db.organizations = [];
  db.members = [];
  db.invitations = [];
}

/** ILIKE de PostgreSQL: `_` y `%` son comodines, igual que en `mode: "insensitive"`. */
function ilike(value: string, pattern: string): boolean {
  const re = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/_/g, ".")
    .replace(/%/g, ".*");
  return new RegExp(`^${re}$`, "i").test(value);
}

function matches(row: Row, where: any): boolean {
  return Object.entries(where ?? {}).every(([key, cond]: [string, any]) => {
    if (cond === undefined) return true;
    if (key === "AND") return cond.every((c: any) => matches(row, c));
    if (key === "organizationId_userId") return matches(row, cond);
    if (key === "organizationId_email") return matches(row, cond);
    const v = row[key];
    if (cond === null || typeof cond !== "object") return v === cond;
    if ("equals" in cond) return ilike(v, cond.equals);
    if ("gt" in cond) return v > cond.gt;
    if ("not" in cond) return v !== cond.not;
    if ("in" in cond) return cond.in.includes(v);
    throw new Error(`fakePrisma: condición no soportada en ${key}`);
  });
}

const tables: Record<string, { rows: () => Row[]; view: (r: Row) => Row }> = {
  User: {
    rows: () => db.users,
    view: (r) => ({
      ...r,
      organizationMemberships: db.members.filter((m) => m.userId === r.id),
    }),
  },
  Organization: {
    rows: () => db.organizations,
    view: (r) => ({ ...r, owner: db.users.find((u) => u.id === r.ownerId) }),
  },
  OrganizationUser: {
    rows: () => db.members,
    view: (r) => ({
      ...r,
      user: db.users.find((u) => u.id === r.userId),
      organization: db.organizations.find((o) => o.id === r.organizationId),
    }),
  },
  OrganizationInvitation: {
    rows: () => db.invitations,
    view: (r) => ({
      ...r,
      organization: db.organizations.find((o) => o.id === r.organizationId),
    }),
  },
};

function insert(model: string, data: Row): Row {
  const rows = tables[model]!.rows();
  const { users, ...plain } = data;
  if (model === "User" && rows.some((r) => r.email === data.email)) {
    throw new Error("P2002 users.email");
  }
  if (
    model === "OrganizationUser" &&
    rows.some((r) => r.userId === data.userId && r.organizationId === data.organizationId)
  ) {
    throw new Error("P2002 organization_users");
  }
  const row = { id: randomUUID(), createdAt: new Date(), ...plain };
  rows.push(row);
  if (users?.create) insert("OrganizationUser", { ...users.create, organizationId: row.id });
  return row;
}

function run({ model, action, args }: Params): unknown {
  const t = tables[model!]!;
  const found = t.rows().filter((r) => matches(r, args?.where));
  switch (action) {
    case "findMany":
      return found.map(t.view);
    case "findFirst":
    case "findUnique":
      return found[0] ? t.view(found[0]) : null;
    case "count":
      return found.length;
    case "create":
      return t.view(insert(model!, args.data));
    case "upsert":
      if (found[0]) return t.view(Object.assign(found[0], args.update));
      return t.view(insert(model!, args.create));
    case "updateMany":
      found.forEach((r) => Object.assign(r, args.data));
      return { count: found.length };
    case "deleteMany":
      for (const r of found) t.rows().splice(t.rows().indexOf(r), 1);
      return { count: found.length };
    default:
      throw new Error(`fakePrisma: acción no soportada ${model}.${action}`);
  }
}

type Middleware = (p: Params, next: (p: Params) => Promise<unknown>) => Promise<unknown>;
const middlewares: Middleware[] = [];
const tick = () => new Promise<void>((r) => setImmediate(r));

function dispatch(params: Params, i = 0, exec = run as (p: Params) => unknown): Promise<unknown> {
  const mw = middlewares[i];
  if (mw) return mw(params, (p) => dispatch(p, i + 1, exec));
  return tick().then(() => exec(params));
}

function modelApi(model: string) {
  return new Proxy({}, {
    get: (_t, action: string) => (args: unknown) => dispatch({ model, action, args }),
  });
}

const models = {
  user: modelApi("User"),
  organization: modelApi("Organization"),
  organizationUser: modelApi("OrganizationUser"),
  organizationInvitation: modelApi("OrganizationInvitation"),
};

const locks = new Map<string, Promise<void>>();

/** Permisos por puesto reales: se leen de la siembra de las migraciones. */
const rolePermissions = [
  ...["0_init", "1_permisos"]
    .map((m) => readFileSync(join(__dirname, `../../prisma/migrations/${m}/migration.sql`), "utf8"))
    .join("\n")
    .matchAll(
    /gen_random_uuid\(\), '(\w+)', '(\w+)', (\w+), (\w+), (\w+), (\w+), (\w+)\)/g
  ),
].map((m) => ({
  role: m[1],
  resource: m[2],
  organizationId: null,
  canView: m[3] === "true",
  canCreate: m[4] === "true",
  canEdit: m[5] === "true",
  canDelete: m[6] === "true",
  canApprove: m[7] === "true",
}));

export const prisma: any = {
  rolePermission: {
    findFirst: async ({ where }: any) =>
      rolePermissions.find(
        (r) => r.role === where.role && r.resource === where.resource && r.organizationId === where.organizationId
      ) ?? null,
  },
  ...models,
  $use: (mw: Middleware) => middlewares.push(mw),
  $transaction: async (fn: (tx: any) => Promise<unknown>) => {
    const releases: Array<() => void> = [];
    const snapshot = structuredClone(db);
    const tx = {
      ...models,
      $executeRaw: (_sql: TemplateStringsArray, key: string) =>
        dispatch({ action: "executeRaw", args: key }, 0, async () => {
          const previous = locks.get(key) ?? Promise.resolve();
          locks.set(key, new Promise<void>((r) => releases.push(r)));
          await previous;
          Object.assign(snapshot, structuredClone(db));
          return 1;
        }),
    };
    try {
      return await fn(tx);
    } catch (e) {
      Object.assign(db, snapshot);
      throw e;
    } finally {
      releases.forEach((r) => r());
    }
  },
};

registerOrganizationScopeMiddleware(prisma);
registerRawQueryGuard(prisma);
