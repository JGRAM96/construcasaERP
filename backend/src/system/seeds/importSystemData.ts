/**
 * Catálogos del sistema: CSV de data/ -> PostgreSQL.
 *
 * - Arranque (bootstrapSystem): modo "missing". Solo inserta lo que falta, así que
 *   repetirlo no cambia nada y una carga interrumpida se completa en el siguiente arranque.
 * - A mano (`npm run seed:system`): modo "overwrite". Además actualiza las filas
 *   existentes con lo que diga el CSV. Usarlo después de editar un CSV.
 */

import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import csv from "csv-parser";
import { PrismaClient } from "@prisma/client";

export type SeedMode = "missing" | "overwrite";
type Row = Record<string, string>;
type Data = Record<string, unknown>;

/** Lo que este archivo usa de un delegado de Prisma. */
type CatalogDelegate = {
  createMany(args: { data: Data[]; skipDuplicates: boolean }): Promise<{ count: number }>;
  upsert(args: { where: Data; create: Data; update: Data }): Promise<unknown>;
};

/** DATA_DIR manda. Sin él: ./data (Docker) o ../data (repositorio, corriendo desde backend/). */
function resolveDataDir(): string {
  const configured = process.env.DATA_DIR?.trim();
  if (configured) return configured;
  const local = path.join(process.cwd(), "data");
  return fs.existsSync(local) ? local : path.join(process.cwd(), "..", "data");
}

const CSV_OPTIONS = {
  mapHeaders: ({ header }: { header: string }) =>
    header.replace(/^\uFEFF/, "").trim(),
  mapValues: ({ value }: { value: string }) =>
    typeof value === "string" ? value.trim() : value,
};

function parseArray(val: string | undefined): string[] {
  if (!val || !val.trim()) return [];
  return val.split(",").map((s) => s.trim()).filter(Boolean);
}

function parseBool(val: string | undefined): boolean {
  if (!val) return false;
  const v = val.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes" || v === "si";
}

function normalizeVariable(val: string | undefined): string {
  if (!val || !val.trim()) return "";
  return val.replace(/[{}]/g, "").trim();
}

function normalizeTypeSat(val: string | undefined): string | null {
  if (!val || !val.trim()) return null;
  const v = val.trim().toLowerCase().replace(/\s+/g, "_");
  if (v === "persona_fisica" || v === "persona_física") return "persona_fisica";
  if (v === "persona_moral") return "persona_moral";
  return v;
}

function nullIfDash(val: string | undefined): string | null {
  if (!val || !val.trim()) return null;
  const v = val.trim();
  if (v === "—" || v === "–" || v === "−" || v === "-") return null;
  return v;
}

function readCsv(filePath: string): Promise<Row[]> {
  return new Promise((resolve, reject) => {
    const rows: Row[] = [];
    fs.createReadStream(filePath)
      .on("error", reject)
      .pipe(csv(CSV_OPTIONS))
      .on("data", (row: Row) => rows.push(row))
      .on("end", () => resolve(rows))
      .on("error", reject);
  });
}

/** Primer encabezado presente (los CSV mezclan snake_case y camelCase). */
function pick(row: Row, ...names: string[]): string {
  for (const name of names) {
    if (row[name] !== undefined) return row[name].trim();
  }
  return "";
}

function toInt(val: string, fallback: number): number {
  return parseInt(val, 10) || fallback;
}

type Catalog = {
  table: string;
  file: string;
  delegate: (prisma: PrismaClient) => unknown;
  /** Clave natural: identifica la fila dentro del CSV y en la base. */
  key: (data: Data) => string;
  where: (data: Data) => Data;
  /** null = fila sin los datos mínimos; se omite. */
  map: (row: Row) => Data | null;
};

function byField(field: string): Pick<Catalog, "key" | "where"> {
  return {
    key: (data) => String(data[field]),
    where: (data) => ({ [field]: data[field] }),
  };
}

function mapClause(row: Row): Data | null {
  const clauseCode = pick(row, "clause_code", "clauseCode");
  if (!clauseCode) return null;
  return {
    clauseCode,
    category: pick(row, "category"),
    title: pick(row, "title"),
    clauseText: pick(row, "clause_text", "clauseText"),
    contractTypes: parseArray(pick(row, "contract_types", "contractTypes")),
    typeSat: normalizeTypeSat(pick(row, "type_sat", "typeSat")),
    resume: pick(row, "resume") || null,
  };
}

function mapVariable(row: Row): Data | null {
  const variable = normalizeVariable(row.variable);
  if (!variable) return null;
  return { variable, label: pick(row, "nombre", "label") || variable };
}

const CATALOGS: Catalog[] = [
  {
    table: "clauses",
    file: "clauses.csv",
    delegate: (p) => p.clause,
    ...byField("clauseCode"),
    map: mapClause,
  },
  {
    table: "clauses",
    file: "clauses_laboral.csv",
    delegate: (p) => p.clause,
    ...byField("clauseCode"),
    map: mapClause,
  },
  {
    table: "contract_archetypes",
    file: "archetypes.csv",
    delegate: (p) => p.contractArchetype,
    ...byField("clauseCode"),
    map: (row) => {
      const clauseCode = pick(row, "clause_code", "clauseCode");
      if (!clauseCode) return null;
      return {
        clauseCode,
        precioAlzado: nullIfDash(row.precio_alzado),
        administracion: nullIfDash(row.administracion),
        remodelacion: nullIfDash(row.remodelacion),
        obraParcial: nullIfDash(row.obra_parcial),
        serviciosTecnicos: nullIfDash(row.servicios_tecnicos),
        destajista: nullIfDash(row.destajista),
        subcontratista: nullIfDash(row.subcontratista),
      };
    },
  },
  {
    table: "clause_variables",
    file: "variables.csv",
    delegate: (p) => p.clauseVariable,
    ...byField("variable"),
    map: mapVariable,
  },
  {
    table: "contract_archetypes_laboral",
    file: "contract_archetypes_laboral.csv",
    delegate: (p) => p.contractArchetypeLaboral,
    key: (d) => `${d.clauseCode}:${d.contractType}`,
    where: (d) => ({
      clauseCode_contractType: {
        clauseCode: d.clauseCode,
        contractType: d.contractType,
      },
    }),
    map: (row) => {
      const contractType = pick(row, "contract_type", "contractType");
      const clauseCode = pick(row, "clause_code", "clauseCode");
      const status = pick(row, "status");
      if (!contractType || !clauseCode || !status) return null;
      return { clauseCode, contractType, status };
    },
  },
  {
    table: "contract_templates_laboral",
    file: "contract_templates_laboral.csv",
    delegate: (p) => p.contractTemplateLaboral,
    ...byField("contractType"),
    map: (row) => {
      const contractType = pick(row, "contractType", "contract_type");
      if (!contractType) return null;
      return {
        contractType,
        templateName:
          pick(row, "templateName", "template_name") ||
          `Plantilla laboral ${contractType}`,
        clauseCodes: parseArray(pick(row, "clauseCodes", "clause_codes")),
      };
    },
  },
  {
    table: "clause_variables_laboral",
    file: "clause_variables_laboral.csv",
    delegate: (p) => p.clauseVariableLaboral,
    ...byField("variable"),
    map: mapVariable,
  },
  {
    table: "quick_contract_sections",
    file: "contract_template_sections.csv",
    delegate: (p) => p.quickContractSection,
    ...byField("sectionCode"),
    map: (row) => {
      const sectionCode = pick(row, "section_code", "sectionCode");
      if (!sectionCode) return null;
      return {
        sectionCode,
        sectionTitle: pick(row, "section_title", "sectionTitle"),
        order: toInt(pick(row, "order"), 0),
      };
    },
  },
  {
    table: "quick_contract_variables",
    file: "contract_template_variables.csv",
    delegate: (p) => p.quickContractVariable,
    ...byField("variable"),
    map: (row) => {
      const base = mapVariable(row);
      if (!base) return null;
      return {
        ...base,
        type: pick(row, "type") || "text",
        source: pick(row, "source") || "form",
      };
    },
  },
  {
    table: "quick_contract_clauses",
    file: "contract_template_clauses.csv",
    delegate: (p) => p.quickContractClause,
    ...byField("clauseCode"),
    map: (row) => {
      const clauseCode = pick(row, "clause_code", "clauseCode");
      if (!clauseCode) return null;
      return {
        clauseCode,
        sectionCode: pick(row, "section_code", "sectionCode"),
        clauseTitle: pick(row, "clause_title", "clauseTitle"),
        clauseText: pick(row, "clause_text", "clauseText"),
        order: toInt(pick(row, "order"), 0),
      };
    },
  },
  {
    table: "quick_contract_form_fields",
    file: "quick_contract_form.csv",
    delegate: (p) => p.quickContractFormField,
    ...byField("field"),
    map: (row) => {
      const field = pick(row, "field");
      if (!field) return null;
      return {
        field,
        label: pick(row, "label") || field,
        type: pick(row, "type") || "text",
        required: parseBool(row.required),
        step: toInt(pick(row, "step"), 1),
        placeholder: pick(row, "placeholder") || null,
      };
    },
  },
  {
    table: "material_catalog",
    file: "materials.csv",
    delegate: (p) => p.materialCatalog,
    ...byField("name"),
    map: (row) => {
      const name = pick(row, "nombre", "name");
      const unit = pick(row, "unidad", "unit");
      if (!name || !unit) return null;
      return { name, unit };
    },
  },
];

export type SeedResult = {
  table: string;
  file: string;
  /** Filas leídas del CSV. */
  read: number;
  /** Filas omitidas por no traer clave. */
  skipped: number;
  /** Filas cuya clave se repite dentro del CSV (gana la última). */
  repeated: number;
  /** Filas insertadas (missing) o insertadas/actualizadas (overwrite). */
  written: number;
};

async function seedCatalog(
  prisma: PrismaClient,
  dataDir: string,
  catalog: Catalog,
  mode: SeedMode
): Promise<SeedResult> {
  const rows = await readCsv(path.join(dataDir, catalog.file));
  const mapped = rows.map(catalog.map).filter((d): d is Data => d !== null);
  const data = [...new Map(mapped.map((d) => [catalog.key(d), d])).values()];
  if (data.length === 0) {
    throw new Error(`Catálogo sin filas válidas: ${catalog.file}`);
  }

  const delegate = catalog.delegate(prisma) as CatalogDelegate;
  let written = 0;
  if (mode === "missing") {
    written = (await delegate.createMany({ data, skipDuplicates: true })).count;
  } else {
    for (const item of data) {
      await delegate.upsert({
        where: catalog.where(item),
        create: item,
        update: item,
      });
      written++;
    }
  }

  return {
    table: catalog.table,
    file: catalog.file,
    read: rows.length,
    skipped: rows.length - mapped.length,
    repeated: mapped.length - data.length,
    written,
  };
}

/** Carga todos los catálogos. Falla si falta un CSV: nunca deja un catálogo vacío en silencio. */
export async function seedSystem(
  prisma: PrismaClient,
  mode: SeedMode = "missing"
): Promise<SeedResult[]> {
  const dataDir = resolveDataDir();
  const missing = CATALOGS.map((c) => c.file).filter(
    (file) => !fs.existsSync(path.join(dataDir, file))
  );
  if (missing.length > 0) {
    throw new Error(`Faltan catálogos en ${dataDir}: ${missing.join(", ")}`);
  }

  const results: SeedResult[] = [];
  for (const catalog of CATALOGS) {
    results.push(await seedCatalog(prisma, dataDir, catalog, mode));
  }
  return results;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    for (const r of await seedSystem(prisma, "overwrite")) {
      console.log(
        `${r.file} -> ${r.table}: ${r.written} filas (leídas ${r.read}, sin clave ${r.skipped}, repetidas ${r.repeated})`
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Error al cargar los catálogos:", err);
    process.exitCode = 1;
  });
}
