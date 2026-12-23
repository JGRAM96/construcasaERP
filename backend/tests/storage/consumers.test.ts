import { existsSync, mkdtempSync, readdirSync, rmSync } from "fs";
import os from "os";
import path from "path";
import { Prisma } from "@prisma/client";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";

const db = {
  worker: { findFirst: jest.fn() },
  workerDocument: { findFirst: jest.fn(), upsert: jest.fn() },
  workerContract: { findFirst: jest.fn(), update: jest.fn() },
  contract: { findMany: jest.fn() },
};
jest.mock("../../src/core/db/prisma", () => ({ prisma: db }));

import {
  buildStoredUrl,
  readStoredFile,
  saveFile,
} from "../../src/core/storage/localStorage.service";
import {
  uploadSignedWorkerContractFile,
  upsertWorkerDocument,
  WorkerFileError,
} from "../../src/modules/construction/workers/workers.service";
import { saveContractWithFolio } from "../../src/modules/contracts/services/contracts.service";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "files-"));
  process.env.STORAGE_DIR = root;
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  db.worker.findFirst.mockResolvedValue({ id: "w1" });
  db.workerDocument.upsert.mockImplementation(async (args: any) => args.update);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  delete process.env.STORAGE_DIR;
});

async function stored(p: string, content = "%PDF-old") {
  await saveFile("contracts", p, Buffer.from(content));
  return buildStoredUrl("contracts", p);
}
const read = async (url: string) => (await readStoredFile(url)).toString();
const files = (p: string) => readdirSync(path.join(root, "contracts", p));
const b64 = (content: string | Buffer) => Buffer.from(content).toString("base64");
const upload = (content: string | Buffer) =>
  upsertWorkerDocument("w1", ORG_A, "ine", { fileBase64: b64(content) });

describe("documentos de trabajador", () => {
  const oldPath = `${ORG_A}/workers/w1/ine-1.pdf`;

  beforeEach(async () => {
    db.workerDocument.findFirst.mockResolvedValue({
      fileUrl: await stored(oldPath),
    });
  });

  const oldUrl = () => buildStoredUrl("contracts", oldPath);

  it("guarda, actualiza la base y al final quita el anterior", async () => {
    db.workerDocument.upsert.mockImplementation(async (args: any) => {
      expect(await read(oldUrl())).toBe("%PDF-old");
      expect(await read(args.update.fileUrl)).toBe("%PDF-new");
      return args.update;
    });
    const out = (await upload("%PDF-new")) as any;
    expect(await read(out.fileUrl)).toBe("%PDF-new");
    await expect(read(oldUrl())).rejects.toThrow();
  });

  it("si la base falla, el viejo sigue y el nuevo se limpia", async () => {
    db.workerDocument.upsert.mockRejectedValue(new Error("db caída"));
    await expect(upload("%PDF-new")).rejects.toThrow("db caída");
    expect(await read(oldUrl())).toBe("%PDF-old");
    expect(files(`${ORG_A}/workers/w1`)).toEqual(["ine-1.pdf"]);
  });

  it("10 MB exactos pasan; 10.5 MB se rechazan sin tocar el anterior", async () => {
    const file = (mb: number) => {
      const buffer = Buffer.alloc(mb * 1024 * 1024);
      buffer.write("%PDF-1.7");
      return buffer;
    };
    await expect(upload(file(10.5))).rejects.toThrow("no debe superar 10 MB");
    expect(await read(oldUrl())).toBe("%PDF-old");
    await expect(upload(file(10))).resolves.toBeTruthy();
  });

  it("HTML se rechaza como error de validación", async () => {
    await expect(upload("<html></html>")).rejects.toBeInstanceOf(WorkerFileError);
    expect(await read(oldUrl())).toBe("%PDF-old");
  });

  it.each([`${ORG_B}/workers/w1/ine.pdf`, `${ORG_A}/workers/w2/ine.pdf`, `${ORG_A}/CO-1.pdf`])(
    "no borra %s aunque esté guardado como anterior",
    async (p) => {
      const foreign = await stored(p);
      db.workerDocument.findFirst.mockResolvedValue({ fileUrl: foreign });
      await upload("%PDF-new");
      expect(await read(foreign)).toBe("%PDF-old");
    }
  );

  it("fileUrl del cliente: solo el ya guardado", async () => {
    await expect(
      upsertWorkerDocument("w1", ORG_A, "ine", { fileUrl: "https://evil/x.pdf" })
    ).rejects.toBeInstanceOf(WorkerFileError);
    expect(db.workerDocument.upsert).not.toHaveBeenCalled();
    await upsertWorkerDocument("w1", ORG_A, "ine", { fileUrl: oldUrl(), textValue: "123" });
    expect(db.workerDocument.upsert.mock.calls[0]![0].update).toEqual({
      textValue: "123",
      fileUrl: undefined,
    });
    expect(await read(oldUrl())).toBe("%PDF-old");
  });

  it("contrato firmado: si la base falla, el anterior sigue", async () => {
    const previous = await stored(`${ORG_A}/workers/w1/contracts/c1-signed-1.pdf`);
    db.workerContract.findFirst.mockResolvedValue({ id: "c1", signedFileUrl: previous });
    db.workerContract.update.mockRejectedValue(new Error("db caída"));
    const send = () => uploadSignedWorkerContractFile("w1", "c1", ORG_A, b64("%PDF-new"));
    await expect(send()).rejects.toThrow("db caída");
    expect(await read(previous)).toBe("%PDF-old");
    expect(files(`${ORG_A}/workers/w1/contracts`)).toEqual(["c1-signed-1.pdf"]);

    db.workerContract.update.mockResolvedValue({});
    const out = await send();
    expect(await read(out!.signedFileUrl)).toBe("%PDF-new");
    await expect(read(previous)).rejects.toThrow();
  });
});

describe("folios de contrato", () => {
  const year = new Date().getFullYear();
  let rows: Array<{ contractId: string; organizationId: string }>;

  const p2002 = () =>
    new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "5" });

  const generate = (organizationId: string, pathPrefix: string, content: string) =>
    saveContractWithFolio({
      organizationId,
      pathPrefix,
      pdfBuffer: Buffer.from(content),
      persist: async (contractId) => {
        if (rows.some((r) => r.contractId === contractId)) throw p2002();
        rows.push({ contractId, organizationId });
      },
    });

  beforeEach(() => {
    rows = [];
    db.contract.findMany.mockImplementation(async ({ where }: any) =>
      rows.filter((r) => !where.organizationId || r.organizationId === where.organizationId)
    );
  });

  it.each([
    ["misma carpeta", () => ORG_A],
    ["carpetas distintas", (i: number) => `${ORG_A}/w${i}`],
  ])("generaciones simultáneas (%s) no se pisan", async (_name, prefix) => {
    const out = await Promise.all([0, 1, 2, 3, 4].map((i) => generate(ORG_A, prefix(i), `pdf-${i}`)));
    expect(new Set(out.map((o) => o.contractId)).size).toBe(5);
    for (let i = 0; i < 5; i++) {
      expect(await read(out[i]!.storageUrl)).toBe(`pdf-${i}`);
    }
  });

  it("otra organización salta los folios ya usados", async () => {
    rows = Array.from({ length: 80 }, (_, i) => ({
      contractId: `CO-${year}-${String(i + 1).padStart(4, "0")}`,
      organizationId: ORG_A,
    }));
    const out = await generate(ORG_B, ORG_B, "b");
    expect(out.contractId).toBe(`CO-${year}-0081`);
    expect(files(ORG_B)).toEqual([`CO-${year}-0081.pdf`]);
  });

  it("no sobrescribe un PDF huérfano", async () => {
    const orphan = await stored(`${ORG_A}/CO-${year}-0001.pdf`);
    const out = await generate(ORG_A, ORG_A, "nuevo");
    expect(out.contractId).toBe(`CO-${year}-0002`);
    expect(await read(orphan)).toBe("%PDF-old");
    expect(existsSync(path.join(root, "contracts", ORG_A, `CO-${year}-0002.pdf`))).toBe(true);
  });
});
