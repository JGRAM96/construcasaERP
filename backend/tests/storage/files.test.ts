import express, { Request, Response } from "express";
import { mkdtempSync, promises as fs, rmSync } from "fs";
import http from "http";
import os from "os";
import path from "path";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";

// Usuario de ORG_A únicamente; sin cabecera x-test-user no hay sesión.
jest.mock("../../src/core/auth/auth.middleware", () => ({
  authenticateUser: (req: any, res: any, next: any) => {
    if (!req.headers["x-test-user"]) return res.status(401).json({});
    req.user = { id: req.headers["x-test-user"], email: "a@test.mx" };
    next();
  },
}));
jest.mock("../../src/core/organizations/organizationAccess", () => ({
  assertOrganizationAccess: async (userId: string, organizationId: string) =>
    userId === "user-a" && organizationId === "11111111-1111-4111-8111-111111111111"
      ? { organizationId, role: "admin" }
      : null,
}));
// El puesto de la prueba (admin) tiene todos los permisos; las reglas por puesto se prueban en
// tests/security/fieldAndFilePermission.test.ts.
jest.mock("../../src/modules/permissions/permissions.service", () => ({
  findRolePermissionWithOrgFallback: async () => ({ canView: true }),
}));
jest.mock("../../src/core/db/prisma", () => ({ prisma: {} }));

process.env.FILES_SIGNING_SECRET = "secreto-de-pruebas-con-mas-de-32-caracteres";

import { saveFile, buildStoredUrl } from "../../src/core/storage/localStorage.service";
import {
  buildSignedFileUrl,
  isPathOwnedByOrganization,
  verifyFileSignature,
} from "../../src/core/storage/storageSignedUrl.service";
import { filesRouter } from "../../src/modules/storage/files.routes";
import { postSignedStorageUrlHandler } from "../../src/modules/storage/storage.controller";

let root: string;
let server: http.Server;
let port: number;

beforeAll(async () => {
  const app = express();
  app.use("/files", filesRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  port = (server.address() as { port: number }).port;
});

afterAll(() => new Promise((r) => server.close(r)));

beforeEach(() => {
  // Carpeta con punto en la ruta: sendFile no debe tratarla como dotfile.
  root = mkdtempSync(path.join(os.tmpdir(), ".files-"));
  process.env.STORAGE_DIR = root;
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;

/** Petición cruda: no normaliza `..` como haría un cliente HTTP de alto nivel. */
function get(url: string, headers: Record<string, string> = { "x-test-user": "user-a" }) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>(
    (resolve, reject) => {
      http
        .get({ host: "127.0.0.1", port, path: url.replace(/^\/backend/, ""), headers }, (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () =>
            resolve({
              status: res.statusCode!,
              headers: res.headers,
              body: Buffer.concat(chunks).toString(),
            })
          );
        })
        .on("error", reject);
    }
  );
}

async function store(p: string, content = "%PDF-1.7 contenido") {
  expect((await saveFile("contracts", p, Buffer.from(content))).error).toBeNull();
  return buildSignedFileUrl("contracts", p, inOneHour());
}

async function signRequest(url: unknown, organizationId = ORG_A) {
  const out = { status: 200, body: undefined as any };
  const res = {
    status(s: number) {
      out.status = s;
      return this;
    },
    json(b: unknown) {
      out.body = b;
      return this;
    },
  };
  await postSignedStorageUrlHandler(
    { organizationId, body: { url }, user: { id: "user-a" } } as unknown as Request,
    res as unknown as Response
  );
  return out;
}

describe("GET /files", () => {
  it("entrega el PDF en línea con cabeceras seguras", async () => {
    const res = await get(await store(`${ORG_A}/doc 1.pdf`));
    expect(res.status).toBe(200);
    expect(res.body).toBe("%PDF-1.7 contenido");
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.headers["content-disposition"]).toMatch(/^inline/);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("private, no-store");
  });

  it("atiende Range", async () => {
    const url = await store(`${ORG_A}/a.pdf`);
    const res = await get(url, { "x-test-user": "user-a", range: "bytes=0-3" });
    expect(res.status).toBe(206);
    expect(res.body).toBe("%PDF");
    const bad = await get(url, { "x-test-user": "user-a", range: "bytes=999-" });
    expect(bad.status).toBe(416);
  });

  it.each([
    ["pagina.html", "<script>alert(1)</script>"],
    ["dibujo.svg", "<svg/>"],
    ["datos.bin", "x"],
  ])("%s se descarga como binario", async (name, content) => {
    const res = await get(await store(`${ORG_A}/${name}`, content));
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/octet-stream");
    expect(res.headers["content-disposition"]).toMatch(/^attachment/);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("exige sesión", async () => {
    expect((await get(await store(`${ORG_A}/a.pdf`), {})).status).toBe(401);
  });

  it("rechaza firma alterada, ausente, vencida o movida a otra ruta", async () => {
    const url = await store(`${ORG_A}/a.pdf`);
    await store(`${ORG_A}/b.pdf`);
    const flipped = url.replace(/.$/, (c) => (c === "0" ? "1" : "0"));
    expect((await get(flipped)).status).toBe(403);
    expect((await get(url.split("?")[0])).status).toBe(403);
    expect((await get(url.replace("a.pdf", "b.pdf"))).status).toBe(403);
    expect((await get(url.replace(/exp=\d+/, `exp=${inOneHour() + 99}`))).status).toBe(403);
    expect((await get(buildSignedFileUrl("contracts", `${ORG_A}/a.pdf`, 1000))).status).toBe(403);
  });

  it.each([`${ORG_B}/x.pdf`, `payroll-receipts/${ORG_B}/p/x.pdf`, `${ORG_B}/${ORG_A}/x.pdf`])(
    "un miembro de A no lee %s aunque la firma sea válida",
    async (p) => {
      expect((await get(await store(p))).status).toBe(403);
    }
  );

  it("lee sus propios recibos con prefijo", async () => {
    expect((await get(await store(`subcontract-receipts/${ORG_A}/p/x.pdf`))).status).toBe(200);
  });

  it.each([
    `/files/contracts/${ORG_A}/../${ORG_B}/x.pdf`,
    `/files/contracts/${ORG_A}/%2e%2e/${ORG_B}/x.pdf`,
    `/files/contracts/${ORG_A}/%252e%252e/x.pdf`,
    `/files/contracts/${ORG_A}/..%2F..%2Fetc%2Fpasswd`,
    `/files/contracts/${ORG_A}/..%5Cx.pdf`,
    `/files/contracts/${ORG_A}/x%00.pdf`,
  ])("rechaza traversal %s", async (p) => {
    await store(`${ORG_B}/x.pdf`);
    expect((await get(`${p}?exp=${inOneHour()}&sig=${"0".repeat(64)}`)).status).toBe(400);
  });

  it("no sigue symlinks aunque la firma sea válida", async () => {
    await store(`${ORG_B}/x.pdf`);
    await fs.mkdir(path.join(root, "contracts", ORG_A), { recursive: true });
    await fs.symlink(
      path.join(root, "contracts", ORG_B, "x.pdf"),
      path.join(root, "contracts", ORG_A, "link.pdf")
    );
    const res = await get(buildSignedFileUrl("contracts", `${ORG_A}/link.pdf`, inOneHour()));
    expect(res.status).toBe(404);
  });

  it("rechaza buckets no permitidos", async () => {
    expect((await get(buildSignedFileUrl("otro", `${ORG_A}/a.pdf`, inOneHour()))).status).toBe(403);
  });
});

describe("firma", () => {
  it("cubre bucket, ruta y expiración", async () => {
    const url = new URL(buildSignedFileUrl("contracts", `${ORG_A}/a.pdf`, 2000), "http://x");
    const sig = url.searchParams.get("sig");
    const p = `${ORG_A}/a.pdf`;
    expect(verifyFileSignature("contracts", p, "2000", sig, 1999)).toBe(true);
    expect(verifyFileSignature("contracts", p, "2000", sig, 2000)).toBe(false);
    expect(verifyFileSignature("otro", p, "2000", sig, 1999)).toBe(false);
    expect(verifyFileSignature("contracts", `${ORG_A}/b.pdf`, "2000", sig, 1999)).toBe(false);
    expect(verifyFileSignature("contracts", p, "2001", sig, 1999)).toBe(false);
    expect(verifyFileSignature("contracts", p, ["2000"], sig, 1999)).toBe(false);
    expect(verifyFileSignature("contracts", p, "2000", "zz", 1999)).toBe(false);
  });

  it("pertenencia solo por prefijos conocidos", () => {
    expect(isPathOwnedByOrganization(`${ORG_A}/a.pdf`, ORG_A)).toBe(true);
    expect(isPathOwnedByOrganization(`payroll-receipts/${ORG_A}/p/a.pdf`, ORG_A)).toBe(true);
    expect(isPathOwnedByOrganization(`${ORG_B}/${ORG_A}/a.pdf`, ORG_A)).toBe(false);
    expect(isPathOwnedByOrganization(`otra/${ORG_A}/a.pdf`, ORG_A)).toBe(false);
    expect(isPathOwnedByOrganization(`payroll-receipts/${ORG_A}`, ORG_A)).toBe(false);
  });
});

describe("POST /storage/signed-url", () => {
  it("devuelve { signedUrl, expiresIn } utilizable", async () => {
    await store(`${ORG_A}/a.pdf`);
    const out = await signRequest(buildStoredUrl("contracts", `${ORG_A}/a.pdf`));
    expect(out.status).toBe(200);
    expect(Object.keys(out.body).sort()).toEqual(["expiresIn", "signedUrl"]);
    expect(out.body.signedUrl).toMatch(/^\/backend\/files\/contracts\/.+\?exp=\d+&sig=[0-9a-f]{64}$/);
    expect((await get(out.body.signedUrl)).status).toBe(200);
  });

  it.each([
    "https://evil.example/a.pdf",
    `https://x.supabase.co/storage/v1/object/public/contracts/${ORG_A}/a.pdf`,
    `/files/contracts/${ORG_A}/%2e%2e/a.pdf`,
    "/etc/passwd",
  ])("URL no reconocida %s -> 400", async (url) => {
    const out = await signRequest(url);
    expect(out.status).toBe(400);
    expect(out.body.signedUrl).toBeUndefined();
  });

  it("organización ajena -> 403", async () => {
    await store(`${ORG_B}/a.pdf`);
    const out = await signRequest(buildStoredUrl("contracts", `${ORG_B}/a.pdf`));
    expect(out.status).toBe(403);
    expect(out.body.signedUrl).toBeUndefined();
  });
});
