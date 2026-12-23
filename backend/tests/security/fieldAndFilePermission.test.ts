import express from "express";
import request from "supertest";

/** Permisos concedidos en cada prueba: "recurso.accion". */
let granted = new Set<string>();
jest.mock("../../src/modules/permissions/permissions.service", () => ({
  findRolePermissionWithOrgFallback: async (_role: string, resource: string) => ({
    canView: granted.has(`${resource}.canView`),
    canEdit: granted.has(`${resource}.canEdit`),
  }),
}));
jest.mock("../../src/core/db/prisma", () => ({ prisma: {} }));

import {
  hideProjectAmounts,
  hideWorkerPrivateFields,
  rejectFieldsWithout,
  WORKER_PRIVATE_FIELDS,
} from "../../src/core/middleware/fieldPermission";
import { requireStoredUrlPermission, resourceForFilePath } from "../../src/core/storage/filePermission";
import { Prisma } from "@prisma/client";

const ORG = "11111111-1111-4111-8111-111111111111";
const worker = {
  id: "w1", name: "Ana", weeklySalary: new Prisma.Decimal("3500.5"), rfc: "R", curp: "C", nss: "N",
  ineUrl: "/files/x", taxCertificateUrl: "/files/y", photoUrl: "/files/z",
  documents: [{ type: "ine", url: "/files/ine" }], createdAt: new Date("2026-01-01T00:00:00Z"),
};

const app = express();
app.use(express.json(), (req, _res, next) => {
  req.role = "residente";
  req.organizationId = ORG;
  next();
});
app.get("/workers", hideWorkerPrivateFields, (_q, r) => void r.json({ workers: [worker] }));
app.get("/payroll", hideWorkerPrivateFields, (_q, r) => void r.json({ items: [{ amount: 10, worker }] }));
app.patch(
  "/workers",
  rejectFieldsWithout("worker_documents", "canEdit", WORKER_PRIVATE_FIELDS),
  (_q, r) => void r.json({ ok: true })
);
app.get("/projects", hideProjectAmounts, (_q, r) =>
  void r.json({ id: "p", budgetAmount: 1, contractExtensionAmount: 2, estimations: { totalContractAmount: 3, remainingToBill: 4, totalEstimated: 5 } })
);
app.post("/sign", requireStoredUrlPermission, (_q, r) => void r.json({ ok: true }));

beforeEach(() => {
  granted = new Set();
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

it("sin worker_documents.canView no viajan datos personales, sueldo ni documentos", async () => {
  const visible = { id: "w1", name: "Ana", createdAt: "2026-01-01T00:00:00.000Z" };
  expect((await request(app).get("/workers")).body).toEqual({ workers: [visible] });
  expect((await request(app).get("/payroll")).body).toEqual({ items: [{ amount: 10, worker: visible }] });
});

it("con el permiso la respuesta queda igual", async () => {
  granted.add("worker_documents.canView");
  const [w] = (await request(app).get("/workers")).body.workers;
  expect(w).toMatchObject({ weeklySalary: "3500.5", curp: "C", documents: [{ type: "ine" }] });
});

it("no se sobrescribe a ciegas lo que no se ve", async () => {
  expect((await request(app).patch("/workers").send({ name: "B" })).status).toBe(200);
  expect((await request(app).patch("/workers").send({ name: "B", weeklySalary: 0 })).status).toBe(403);
  granted.add("worker_documents.canEdit");
  expect((await request(app).patch("/workers").send({ weeklySalary: 1 })).status).toBe(200);
});

it("sin financial.canView la obra no trae montos del contrato", async () => {
  expect((await request(app).get("/projects")).body).toEqual({ id: "p", estimations: { totalEstimated: 5 } });
});

it.each([
  [`${ORG}/workers/w1/ine-1.pdf`, "worker_documents"],
  [`${ORG}/workers/w1/contracts/c1-signed-1.pdf`, "worker_documents"],
  [`${ORG}/estimations/p1/1.pdf`, "estimations"],
  [`${ORG}/orders-invoices/o1/1.pdf`, "orders"],
  [`${ORG}/supplier-payment-receipts/o1/1.pdf`, "orders"],
  [`subcontract-receipts/${ORG}/p1/1.pdf`, "subcontracts"],
  [`payroll-receipts/${ORG}/n1/w1.pdf`, "payroll"],
  [`${ORG}/w1/CO-1.pdf`, "contracts"],
  [`${ORG}/CO-1.pdf`, "contracts"],
  [`${ORG}/otra-cosa/x.pdf`, "contracts"],
])("%s exige %s", async (path, resource) => {
  expect(resourceForFilePath(path)).toBe(resource);
  const sign = () => request(app).post("/sign").send({ url: `/files/contracts/${path}` });
  expect((await sign()).status).toBe(403);
  granted.add(`${resource}.canView`);
  expect((await sign()).status).toBe(200);
});
