import { mkdtempSync, rmSync } from "fs";
import os from "os";
import path from "path";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";

const db = {
  worker: { findFirst: jest.fn() },
  workerDocument: { findFirst: jest.fn(), upsert: jest.fn() },
};
jest.mock("../../src/core/db/prisma", () => ({ prisma: db }));

import {
  buildStoredUrl,
  readStoredFile,
  saveFile,
} from "../../src/core/storage/localStorage.service";
import { upsertWorkerDocument } from "../../src/modules/construction/workers/workers.service";
import { uploadContractPdfToStorage } from "../../src/modules/contracts/services/contracts.service";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "files-"));
  process.env.STORAGE_DIR = root;
  db.worker.findFirst.mockResolvedValue({ id: "w1" });
  db.workerDocument.upsert.mockImplementation(async (args: any) => args.update);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  delete process.env.STORAGE_DIR;
});

async function stored(p: string) {
  await saveFile("contracts", p, Buffer.from("%PDF-old"));
  return buildStoredUrl("contracts", p);
}

const upload = (content: string) =>
  upsertWorkerDocument("w1", ORG_A, "ine", {
    fileBase64: Buffer.from(content).toString("base64"),
  });

it("guarda el PDF de contrato en la misma ruta y devuelve /files/...", async () => {
  const out = await uploadContractPdfToStorage({
    pathPrefix: `${ORG_A}/w1`,
    fileName: "CO-1.pdf",
    pdfBuffer: Buffer.from("%PDF-1"),
  });
  expect(out.publicUrl).toBe(`/files/contracts/${ORG_A}/w1/CO-1.pdf`);
  expect((await readStoredFile(out.publicUrl)).toString()).toBe("%PDF-1");
});

it("reemplaza el documento propio", async () => {
  const previous = await stored(`${ORG_A}/workers/w1/ine-1.pdf`);
  db.workerDocument.findFirst.mockResolvedValue({ fileUrl: previous });
  const out = await upload("%PDF-new");
  await expect(readStoredFile(previous)).rejects.toThrow();
  expect((await readStoredFile((out as any).fileUrl)).toString()).toBe("%PDF-new");
});

it("no borra un archivo de otra organización puesto como URL anterior", async () => {
  const foreign = await stored(`${ORG_B}/workers/w9/ine-1.pdf`);
  db.workerDocument.findFirst.mockResolvedValue({ fileUrl: foreign });
  await upload("%PDF-new");
  expect((await readStoredFile(foreign)).toString()).toBe("%PDF-old");
});

it("rechaza HTML sin borrar el archivo anterior", async () => {
  const previous = await stored(`${ORG_A}/workers/w1/ine-1.pdf`);
  db.workerDocument.findFirst.mockResolvedValue({ fileUrl: previous });
  await expect(upload("<html></html>")).rejects.toThrow("no admitido");
  expect((await readStoredFile(previous)).toString()).toBe("%PDF-old");
});
