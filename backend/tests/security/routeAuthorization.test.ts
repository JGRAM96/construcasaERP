/**
 * Recorre TODAS las rutas montadas y falla si alguna no pasa por un middleware que autorice
 * (requirePermission o verificación de administrador). Autenticar no basta.
 */
process.env.MODULE_PAYROLL = "true"; // incluye las rutas de nómina, hoy apagadas

jest.mock("../../src/core/db/prisma", () => ({ prisma: {} }));

import { createApp } from "../../src/createApp";

/** Rutas sin permiso por puesto, con su razón. Agregar aquí exige justificarlo. */
const JUSTIFIED = new Map([
  ["GET /health", "Pública, sin datos"],
  ["GET /auth/me", "Solo la propia identidad"],
  ["GET /user/plan", "Límites de la empresa; la usan todas las pantallas"],
  ["GET /organizations/me", "Solo las membresías propias"],
  ["POST /organizations/", "El servicio la limita a INITIAL_ADMIN_EMAIL o base vacía"],
  ["GET /organization/invitations/me", "Solo las invitaciones del propio correo"],
  ["GET /organization/invitations/resolve-token", "Exige que el correo coincida"],
  ["POST /organization/invitations/accept", "Exige que el correo coincida"],
  ["POST /organization/invitations/:id/decline", "Exige que el correo coincida"],
  ["POST /feedback/", "Buzón de comentarios; solo escribe"],
]);

type Handler = { isAuthorizationGuard?: boolean; stack?: Layer[] };
type Layer = {
  regexp: RegExp & { fast_slash?: boolean };
  handle: Handler;
  route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: Handler }> };
};

function collect(stack: Layer[], prefix = "", inherited = false): Array<{ name: string; guarded: boolean }> {
  let guarded = inherited;
  const out: Array<{ name: string; guarded: boolean }> = [];
  for (const layer of stack) {
    if (layer.route) {
      const { path, methods, stack: handlers } = layer.route;
      // El último es el controlador: un guard después de él no protegería nada.
      const own = handlers.slice(0, -1).some((h) => h.handle.isAuthorizationGuard === true);
      for (const method of Object.keys(methods)) {
        if (method !== "_all") out.push({ name: `${method.toUpperCase()} ${prefix}${path}`, guarded: guarded || own });
      }
    } else if (layer.handle.stack) {
      const mount = layer.regexp.fast_slash
        ? ""
        : layer.regexp.source.replace("^\\/", "/").replace("\\/?(?=\\/|$)", "").replace(/\\/g, "");
      out.push(...collect(layer.handle.stack, prefix + mount, guarded));
    } else if (layer.regexp.fast_slash && layer.handle.isAuthorizationGuard) {
      guarded = true; // router.use(guard): protege lo que se registra después
    }
  }
  return out;
}

const app = createApp() as unknown as { _router: { stack: Layer[] } };
const routes = collect(app._router.stack).filter((r) => !r.name.endsWith(" *"));

it("encuentra las rutas, incluida nómina", () => {
  expect(routes.length).toBeGreaterThan(90);
  expect(routes.map((r) => r.name)).toEqual(
    expect.arrayContaining(["GET /payroll/:id", "GET /files/:bucket/*", "GET /admin/metrics"])
  );
});

it("toda ruta autoriza o está justificada", () => {
  expect(routes.filter((r) => !r.guarded && !JUSTIFIED.has(r.name)).map((r) => r.name)).toEqual([]);
});

it("la lista de excepciones no tiene sobrantes", () => {
  const open = new Set(routes.filter((r) => !r.guarded).map((r) => r.name));
  expect([...JUSTIFIED.keys()].filter((name) => !open.has(name))).toEqual([]);
});
