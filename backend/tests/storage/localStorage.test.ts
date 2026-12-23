import { mkdtempSync, promises as fs, rmSync } from "fs";
import os from "os";
import path from "path";
import {
  buildStoredUrl,
  listFiles,
  parseStoredUrl,
  readStoredFile,
  removeFile,
  moveOrganizationTreeToTrash,
  resolveExistingFile,
  saveFile,
} from "../../src/core/storage/localStorage.service";
import { detectUploadKind } from "../../src/core/storage/fileTypes";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";

let root: string;
let outside: string;

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "files-"));
  outside = mkdtempSync(path.join(os.tmpdir(), "outside-"));
  process.env.STORAGE_DIR = root;
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
  delete process.env.STORAGE_DIR;
});

const save = (p: string, text = "x", upsert?: boolean) =>
  saveFile("contracts", p, Buffer.from(text), { upsert });

describe("disco local", () => {
  it("guarda y lee a través de la URL almacenada", async () => {
    const p = `${ORG_A}/workers/w 1/año #1?.pdf`;
    expect((await save(p, "hola")).error).toBeNull();
    const url = buildStoredUrl("contracts", p);
    expect(url).toBe(`/files/contracts/${ORG_A}/workers/w%201/a%C3%B1o%20%231%3F.pdf`);
    expect(parseStoredUrl(url)).toEqual({ bucket: "contracts", path: p });
    expect((await readStoredFile(url)).toString()).toBe("hola");
  });

  it("upsert:false no sobrescribe y upsert:true sí; no deja temporales", async () => {
    await save(`${ORG_A}/a.pdf`, "uno", false);
    const second = await save(`${ORG_A}/a.pdf`, "dos", false);
    expect(second.error?.message).toBe("El archivo ya existe");
    const url = buildStoredUrl("contracts", `${ORG_A}/a.pdf`);
    expect((await readStoredFile(url)).toString()).toBe("uno");
    expect((await save(`${ORG_A}/a.pdf`, "tres", true)).error).toBeNull();
    expect((await readStoredFile(url)).toString()).toBe("tres");
    expect(await fs.readdir(path.join(root, "contracts", ORG_A))).toEqual(["a.pdf"]);
  });

  it("escrituras simultáneas con upsert:false: solo una gana", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => save(`${ORG_A}/race.pdf`, String(i), false))
    );
    expect(results.filter((r) => !r.error)).toHaveLength(1);
  });

  it("propaga errores de disco sin revelar rutas del servidor", async () => {
    await save(`${ORG_A}/file`, "x");
    const { error } = await save(`${ORG_A}/file/child.pdf`);
    expect(error).toBeInstanceOf(Error);
    expect(error?.message).not.toContain(root);
  });

  it.each([
    "../fuera.pdf",
    `${ORG_A}/../../fuera.pdf`,
    `${ORG_A}/..`,
    `${ORG_A}//a.pdf`,
    `/${ORG_A}/a.pdf`,
    `${ORG_A}\\..\\a.pdf`,
    `${ORG_A}/a\0.pdf`,
    `${ORG_A}/%2e%2e/a.pdf`,
  ])("rechaza la ruta %j al guardar y borrar", async (p) => {
    expect((await save(p)).error).not.toBeNull();
    expect((await removeFile("contracts", p)).error).not.toBeNull();
    expect(await resolveExistingFile("contracts", p)).toBeNull();
  });

  it.each([
    `/files/contracts/${ORG_A}/../b.pdf`,
    `/files/contracts/${ORG_A}/%2e%2e/b.pdf`,
    `/files/contracts/${ORG_A}/%252e%252e/b.pdf`,
    `/files/contracts/${ORG_A}%2F..%2Fb.pdf`,
    `/files/contracts/${ORG_A}/a%5Cb.pdf`,
    `/files/contracts/${ORG_A}/a%00.pdf`,
    `/files/contracts/${ORG_A}/%E0%A4%A.pdf`,
    `/files/contracts/${ORG_A}/a.pdf?x=1`,
    `/files/../${ORG_A}/a.pdf`,
    `https://x.supabase.co/storage/v1/object/public/contracts/${ORG_A}/a.pdf`,
    `/files/contracts`,
  ])("no parsea %s", (url) => {
    expect(parseStoredUrl(url)).toBeNull();
  });

  it("no sigue enlaces simbólicos al leer, guardar ni borrar", async () => {
    await fs.writeFile(path.join(outside, "secreto.pdf"), "secreto");
    await fs.mkdir(path.join(root, "contracts", ORG_A), { recursive: true });
    await fs.symlink(outside, path.join(root, "contracts", ORG_A, "dir"));
    await fs.symlink(
      path.join(outside, "secreto.pdf"),
      path.join(root, "contracts", ORG_A, "link.pdf")
    );
    expect(await resolveExistingFile("contracts", `${ORG_A}/dir/secreto.pdf`)).toBeNull();
    expect(await resolveExistingFile("contracts", `${ORG_A}/link.pdf`)).toBeNull();
    expect((await save(`${ORG_A}/dir/nuevo/a.pdf`, "x", true)).error).not.toBeNull();
    expect((await removeFile("contracts", `${ORG_A}/dir/secreto.pdf`)).error).not.toBeNull();
    expect(await fs.readdir(outside)).toEqual(["secreto.pdf"]);
  });

  it("borra y lista; borrar lo inexistente no es error", async () => {
    await save(`${ORG_A}/a.pdf`);
    expect((await listFiles("contracts", ORG_A)).data).toEqual([
      { name: "a.pdf", isDirectory: false },
    ]);
    expect((await removeFile("contracts", `${ORG_A}/a.pdf`)).error).toBeNull();
    expect((await removeFile("contracts", `${ORG_A}/a.pdf`)).error).toBeNull();
    expect((await listFiles("contracts", "no-existe")).data).toEqual([]);
  });

  it("mueve a la papelera solo lo de la organización, incluidos recibos", async () => {
    for (const org of [ORG_A, ORG_B]) {
      await save(`${org}/a.pdf`, org);
      await save(`payroll-receipts/${org}/p/a.pdf`);
      await save(`subcontract-receipts/${org}/p/a.pdf`);
    }
    const out = await moveOrganizationTreeToTrash("contracts", ORG_A);
    expect(out.errors).toEqual([]);
    expect(path.dirname(out.trashPath!)).toBe(path.join(root, ".papelera"));
    expect(await fs.readFile(path.join(out.trashPath!, "archivos", "a.pdf"), "utf8")).toBe(ORG_A);
    expect((await fs.readdir(out.trashPath!)).sort()).toEqual([
      "archivos",
      "payroll-receipts",
      "subcontract-receipts",
    ]);
    for (const prefix of ["", "payroll-receipts/", "subcontract-receipts/"]) {
      const dir = path.join(root, "contracts", prefix);
      expect(await fs.readdir(dir)).not.toContain(ORG_A);
      expect(await fs.readdir(dir)).toContain(ORG_B);
    }
    for (const bad of ["", "..", `${ORG_B}/x`]) {
      expect((await moveOrganizationTreeToTrash("contracts", bad)).errors).toHaveLength(1);
    }
    expect(await fs.readdir(path.join(root, "contracts"))).toContain(ORG_B);
  });

  it("la papelera no se puede parsear, listar ni resolver", async () => {
    expect(parseStoredUrl("/files/.papelera/x/a.pdf")).toBeNull();
    expect(parseStoredUrl("/files/contracts/.papelera/a.pdf")).toBeNull();
    expect(await resolveExistingFile(".papelera", "x/a.pdf")).toBeNull();
    expect((await listFiles(".papelera", "x")).error).not.toBeNull();
  });

  it("detecta el tipo por contenido", () => {
    expect(detectUploadKind(Buffer.from("%PDF-1.7"))).toBe("pdf");
    expect(detectUploadKind(Buffer.from("ffd8ffe0", "hex"))).toBe("jpg");
    expect(detectUploadKind(Buffer.from("<html><script>1</script>"))).toBeNull();
    expect(detectUploadKind(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  });
});
