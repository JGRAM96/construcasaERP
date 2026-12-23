import { existsSync, mkdtempSync, rmSync } from "fs";
import os from "os";
import path from "path";
import type { Request, Response } from "express";
import request from "supertest";

const ORG = "11111111-1111-4111-8111-111111111111";

const calls: string[] = [];
let failOn = "";
const tx = new Proxy(
  {},
  {
    get: (_t, model: string) =>
      new Proxy(
        {},
        {
          get: (_m, op: string) => async () => {
            const name = `${model}.${op}`;
            calls.push(name);
            if (name === failOn) throw new Error("FK violation");
            if (op === "findMany") return [{ id: "p1" }];
            return { id: ORG, count: 0 };
          },
        }
      ),
  }
);
const db = {
  $transaction: (fn: (t: unknown) => Promise<unknown>) => fn(tx),
  organization: { findUnique: jest.fn() },
  organizationUser: { findFirst: jest.fn() },
};
jest.mock("../../src/core/db/prisma", () => ({ prisma: db }));

process.env.FILES_SIGNING_SECRET = "secreto-de-pruebas-con-mas-de-32-caracteres";

import { saveFile } from "../../src/core/storage/localStorage.service";
import { deleteOrganization } from "../../src/modules/organizations/controllers/organizations.controller";
import { createApp } from "../../src/createApp";

let root: string;
const file = () => path.join(root, "contracts", ORG, "a.pdf");

beforeEach(async () => {
  root = mkdtempSync(path.join(os.tmpdir(), "files-"));
  process.env.STORAGE_DIR = root;
  calls.length = 0;
  failOn = "";
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
  db.organization.findUnique.mockResolvedValue({ ownerId: "owner" });
  await saveFile("contracts", `${ORG}/a.pdf`, Buffer.from("%PDF"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  delete process.env.STORAGE_DIR;
});

async function remove(userId: string) {
  const out = { status: 200 };
  const res = {
    status(s: number) {
      out.status = s;
      return this;
    },
    json() {
      return this;
    },
    send() {
      return this;
    },
  };
  await deleteOrganization(
    { user: { id: userId }, params: { id: ORG } } as unknown as Request,
    res as unknown as Response
  );
  return out.status;
}

describe("borrar empresa", () => {
  it("un administrador que no es owner no puede", async () => {
    db.organizationUser.findFirst.mockResolvedValue({ role: "admin" });
    expect(await remove("admin")).toBe(403);
    expect(calls).toEqual([]);
    expect(existsSync(file())).toBe(true);
  });

  it("si la base falla, los archivos no se tocan", async () => {
    failOn = "organization.delete";
    expect(await remove("owner")).toBe(500);
    expect(existsSync(file())).toBe(true);
  });

  it("borra pagos antes que pedidos y proveedores, y aparta los archivos", async () => {
    expect(await remove("owner")).toBeLessThan(300);
    const at = (n: string) => calls.indexOf(n);
    expect(at("supplierPayment.deleteMany")).toBeGreaterThan(-1);
    expect(at("supplierPayment.deleteMany")).toBeLessThan(at("materialOrder.deleteMany"));
    expect(at("supplierPayment.deleteMany")).toBeLessThan(at("supplier.deleteMany"));
    expect(at("project_schedules.deleteMany")).toBeLessThan(at("project.deleteMany"));
    expect(existsSync(file())).toBe(false);
    expect(existsSync(path.join(root, ".papelera"))).toBe(true);
  });
});

it("cuerpo mayor a 15 MB: 413 con mensaje en español", async () => {
  const res = await request(createApp())
    .post("/workers/x/documents")
    .set("Sec-Fetch-Site", "same-origin")
    .set("Content-Type", "application/json")
    .send(JSON.stringify({ fileBase64: "A".repeat(16 * 1024 * 1024) }));
  expect(res.status).toBe(413);
  expect(res.body.message).toContain("máximo permitido es de 10 MB");
});
