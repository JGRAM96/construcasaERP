/** Anti-CSRF y cobertura de autenticación en todas las rutas montadas. */
import request from "supertest";

jest.mock("../../src/core/db/prisma", () => ({
  // Cualquier acceso a la base sin identidad hace fallar la prueba.
  prisma: new Proxy({}, {
    get(_t, prop) {
      throw new Error(`Acceso a la base sin identidad: prisma.${String(prop)}`);
    },
  }),
}));

import { createApp } from "../../src/createApp";

const app = createApp();
const ORIGIN = "https://erp.example.com";
/** 401 = pasó el control de origen y se detuvo por falta de identidad. */
const PASSED = 401;

beforeEach(() => {
  for (const m of ["log", "warn", "error"] as const) {
    jest.spyOn(console, m).mockImplementation(() => undefined);
  }
});

describe("anti-CSRF", () => {
  const send = (headers: Record<string, string>) =>
    request(app).post("/organizations").set(headers).send({ name: "x" });

  it.each([
    ["Origin ajeno", { Origin: "https://atacante.com" }],
    ["Origin ajeno aunque diga same-origin", { Origin: "https://atacante.com", "Sec-Fetch-Site": "same-origin" }],
    ["subdominio parecido", { Origin: "https://erp.example.com.atacante.com" }],
    ["mismo dominio por http", { Origin: "http://erp.example.com" }],
    ["Origin null", { Origin: "null" }],
    ["sin Origin ni Sec-Fetch-Site", {}],
    ["sin Origin, cross-site", { "Sec-Fetch-Site": "cross-site" }],
    ["sin Origin, same-site", { "Sec-Fetch-Site": "same-site" }],
  ])("403: %s", async (_n, headers) => {
    const res = await send(headers as Record<string, string>);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("ORIGIN_NOT_ALLOWED");
  });

  it.each([
    ["Origin correcto", { Origin: ORIGIN }],
    ["sin Origin pero same-origin", { "Sec-Fetch-Site": "same-origin" }],
  ])("pasa: %s", async (_n, headers) => {
    expect((await send(headers as Record<string, string>)).status).toBe(PASSED);
  });

  it.each(["put", "patch", "delete"] as const)("también protege %s", async (method) => {
    expect((await request(app)[method]("/organizations/x")).status).toBe(403);
  });

  it("un formulario simple de otra página se rechaza", async () => {
    const res = await request(app)
      .post("/organizations")
      .type("form")
      .set("Origin", "https://atacante.com")
      .send("name=x");
    expect(res.status).toBe(403);
  });
});

type Layer = {
  regexp: RegExp & { fast_slash?: boolean };
  route?: { path: string; methods: Record<string, boolean> };
  handle: { stack?: Layer[] };
};

function listRoutes(stack: Layer[], prefix = ""): Array<{ method: string; path: string }> {
  return stack.flatMap((layer) => {
    if (layer.route) {
      const path = prefix + layer.route.path;
      return Object.keys(layer.route.methods)
        .filter((m) => m !== "_all")
        .map((method) => ({ method, path }));
    }
    if (!layer.handle.stack) return [];
    const mount = layer.regexp.fast_slash
      ? ""
      : layer.regexp.source.replace("^\\/", "/").replace("\\/?(?=\\/|$)", "").replace(/\\/g, "");
    return listRoutes(layer.handle.stack, prefix + mount);
  });
}

describe("todas las rutas exigen identidad", () => {
  const routes = listRoutes((app as unknown as { _router: { stack: Layer[] } })._router.stack).filter(
    (r) => r.path !== "/health" && r.path !== "*"
  );

  it("encuentra las rutas de la app", () => {
    expect(routes.length).toBeGreaterThan(60);
    expect(routes.some((r) => r.path === "/files/:bucket/*")).toBe(true);
  });

  it("responden 401 sin token", async () => {
    const open: string[] = [];
    for (const { method, path } of routes) {
      const url = path.replace(/:\w+/g, "11111111-1111-4111-8111-111111111111").replace("*", "a.pdf");
      const res = await (request(app) as any)[method](url).set("Origin", ORIGIN);
      if (res.status !== 401) open.push(`${method.toUpperCase()} ${path} → ${res.status}`);
    }
    expect(open).toEqual([]);
  });

  it("/health es pública y no revela datos", async () => {
    const res = await request(app).get("/health");
    expect(res.body).toEqual({ status: "ok", service: "construcasa-erp" });
  });
});
