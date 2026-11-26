/**
 * System Data Seed - Importa todos los CSV desde data/ a Supabase vía Prisma
 * Ejecutar: npm run seed:system
 */

import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import { randomUUID } from "crypto";
import csv from "csv-parser";
import { PrismaClient } from "@prisma/client";

const defaultPrisma = new PrismaClient();
let _activePrisma: PrismaClient | null = null;
function getPrisma(): PrismaClient {
  return _activePrisma ?? defaultPrisma;
}
const DATA_DIR =
  process.env.DATA_DIR ??
  path.join(process.cwd(), "data");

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

function readCsv<T>(filePath: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(filePath)) {
      resolve([]);
      return;
    }
    const rows: T[] = [];
    fs.createReadStream(filePath)
      .pipe(csv(CSV_OPTIONS))
      .on("data", (row: T) => rows.push(row))
      .on("end", () => resolve(rows))
      .on("error", reject);
  });
}

async function importClauses(): Promise<number> {
  const filePath = path.join(DATA_DIR, "clauses.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const clauseCode =
      (row.clause_code ?? row.clauseCode ?? "").trim();
    if (!clauseCode) continue;

    const contractTypes = parseArray(
      row.contract_types ?? row.contractTypes ?? ""
    );
    const clauseText =
      (row.clause_text ?? row.clauseText ?? "").trim() || "";
    const typeSat = normalizeTypeSat(row.type_sat ?? row.typeSat);
    const resume =
      (row.resume ?? "").trim() || null;

    await getPrisma().clause.upsert({
      where: { clauseCode },
      update: {
        category: (row.category ?? "").trim(),
        title: (row.title ?? "").trim(),
        clauseText,
        contractTypes,
        typeSat,
        resume,
      },
      create: {
        id: randomUUID(),
        clauseCode,
        category: (row.category ?? "").trim(),
        title: (row.title ?? "").trim(),
        clauseText,
        contractTypes,
        typeSat,
        resume,
      },
    });
    count++;
  }
  return count;
}

async function importClausesLaboral(): Promise<number> {
  const filePath = path.join(DATA_DIR, "clauses_laboral.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const clauseCode =
      (row.clauseCode ?? row.clause_code ?? "").trim();
    if (!clauseCode) continue;

    const contractTypes = parseArray(
      row.contractTypes ?? row.contract_types ?? ""
    );
    const clauseText =
      (row.clauseText ?? row.clause_text ?? "").trim() || "";
    const typeSat = normalizeTypeSat(row.typeSat ?? row.type_sat);
    const resume =
      (row.resume ?? "").trim() || null;

    await getPrisma().clause.upsert({
      where: { clauseCode },
      update: {
        category: (row.category ?? "").trim(),
        title: (row.title ?? "").trim(),
        clauseText,
        contractTypes,
        typeSat,
        resume,
      },
      create: {
        id: randomUUID(),
        clauseCode,
        category: (row.category ?? "").trim(),
        title: (row.title ?? "").trim(),
        clauseText,
        contractTypes,
        typeSat,
        resume,
      },
    });
    count++;
  }
  return count;
}

async function importArchetypes(): Promise<number> {
  const filePath = path.join(DATA_DIR, "archetypes.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  const cols = [
    "precio_alzado",
    "administracion",
    "remodelacion",
    "obra_parcial",
    "servicios_tecnicos",
    "destajista",
    "subcontratista",
  ] as const;
  const dbCols = [
    "precioAlzado",
    "administracion",
    "remodelacion",
    "obraParcial",
    "serviciosTecnicos",
    "destajista",
    "subcontratista",
  ] as const;

  let count = 0;
  for (const row of rows) {
    const clauseCode =
      (row.clause_code ?? row.clauseCode ?? "").trim();
    if (!clauseCode) continue;

    const data: Record<string, string | null> = { clauseCode };
    for (let i = 0; i < cols.length; i++) {
      data[dbCols[i]] = nullIfDash(row[cols[i]]);
    }

    await getPrisma().contractArchetype.upsert({
      where: { clauseCode },
      update: data as any,
      create: { id: randomUUID(), ...(data as any) },
    });
    count++;
  }
  return count;
}

async function importVariables(): Promise<number> {
  const filePath = path.join(DATA_DIR, "variables.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const variableRaw = row.variable ?? "";
    const variable = normalizeVariable(variableRaw);
    if (!variable) continue;

    const label =
      (row.nombre ?? row.label ?? variable).trim();

    await getPrisma().clauseVariable.upsert({
      where: { variable },
      update: { label },
      create: { id: randomUUID(), variable, label },
    });
    count++;
  }
  return count;
}

async function importContractArchetypesLaboral(): Promise<number> {
  const filePath = path.join(DATA_DIR, "contract_archetypes_laboral.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const contractType =
      (row.contract_type ?? row.contractType ?? "").trim();
    const clauseCode =
      (row.clause_code ?? row.clauseCode ?? "").trim();
    const status = (row.status ?? "").trim();

    if (!contractType || !clauseCode || !status) continue;

    await getPrisma().contractArchetypeLaboral.upsert({
      where: {
        clauseCode_contractType: { clauseCode, contractType },
      },
      update: { status },
      create: {
        id: randomUUID(),
        clauseCode,
        contractType,
        status,
      },
    });
    count++;
  }
  return count;
}

async function importContractTemplatesLaboral(): Promise<number> {
  const filePath = path.join(DATA_DIR, "contract_templates_laboral.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const contractType =
      (row.contractType ?? row.contract_type ?? "").trim();
    if (!contractType) continue;

    const clauseCodes = parseArray(
      row.clauseCodes ?? row.clause_codes ?? ""
    );
    const templateName =
      (row.templateName ?? row.template_name ?? "").trim() ||
      `Plantilla laboral ${contractType}`;

    await getPrisma().contractTemplateLaboral.upsert({
      where: { contractType },
      update: { templateName, clauseCodes },
      create: {
        id: randomUUID(),
        contractType,
        templateName,
        clauseCodes,
      },
    });
    count++;
  }
  return count;
}

async function importClauseVariablesLaboral(): Promise<number> {
  const filePath = path.join(DATA_DIR, "clause_variables_laboral.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const variable = normalizeVariable(row.variable ?? "");
    if (!variable) continue;

    const label = (row.label ?? variable).trim();

    await getPrisma().clauseVariableLaboral.upsert({
      where: { variable },
      update: { label },
      create: { id: randomUUID(), variable, label },
    });
    count++;
  }
  return count;
}

async function importQuickContractSections(): Promise<number> {
  const filePath = path.join(DATA_DIR, "contract_template_sections.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const sectionCode =
      (row.section_code ?? row.sectionCode ?? "").trim();
    if (!sectionCode) continue;

    const sectionTitle =
      (row.section_title ?? row.sectionTitle ?? "").trim();
    const order = parseInt((row.order ?? "0").trim(), 10) || 0;

    await getPrisma().quickContractSection.upsert({
      where: { sectionCode },
      update: { sectionTitle, order },
      create: {
        id: randomUUID(),
        sectionCode,
        sectionTitle,
        order,
      },
    });
    count++;
  }
  return count;
}

async function importQuickContractVariables(): Promise<number> {
  const filePath = path.join(DATA_DIR, "contract_template_variables.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const variable = normalizeVariable(row.variable ?? "");
    if (!variable) continue;

    const label = (row.label ?? variable).trim();
    const type = (row.type ?? "text").trim();
    const source = (row.source ?? "form").trim();

    await getPrisma().quickContractVariable.upsert({
      where: { variable },
      update: { label, type, source },
      create: {
        id: randomUUID(),
        variable,
        label,
        type,
        source,
      },
    });
    count++;
  }
  return count;
}

async function importQuickContractClauses(): Promise<number> {
  const filePath = path.join(DATA_DIR, "contract_template_clauses.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const clauseCode =
      (row.clause_code ?? row.clauseCode ?? "").trim();
    if (!clauseCode) continue;

    const sectionCode =
      (row.section_code ?? row.sectionCode ?? "").trim();
    const clauseTitle =
      (row.clause_title ?? row.clauseTitle ?? "").trim();
    const clauseText =
      (row.clause_text ?? row.clauseText ?? "").trim();
    const order = parseInt((row.order ?? "0").trim(), 10) || 0;

    await getPrisma().quickContractClause.upsert({
      where: { clauseCode },
      update: { sectionCode, clauseTitle, clauseText, order },
      create: {
        id: randomUUID(),
        clauseCode,
        sectionCode,
        clauseTitle,
        clauseText,
        order,
      },
    });
    count++;
  }
  return count;
}

async function importQuickContractForm(): Promise<number> {
  const filePath = path.join(DATA_DIR, "quick_contract_form.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const field = (row.field ?? "").trim();
    if (!field) continue;

    const label = (row.label ?? field).trim();
    const type = (row.type ?? "text").trim();
    const required = parseBool(row.required);
    const step = parseInt((row.step ?? "1").trim(), 10) || 1;
    const placeholder =
      (row.placeholder ?? "").trim() || null;

    await getPrisma().quickContractFormField.upsert({
      where: { field },
      update: { label, type, required, step, placeholder },
      create: {
        id: randomUUID(),
        field,
        label,
        type,
        required,
        step,
        placeholder,
      },
    });
    count++;
  }
  return count;
}

async function importMaterials(): Promise<number> {
  const filePath = path.join(DATA_DIR, "materials.csv");
  const rows = await readCsv<Record<string, string>>(filePath);
  if (rows.length === 0) return 0;

  let count = 0;
  for (const row of rows) {
    const name =
      (row.nombre ?? row.name ?? "").trim();
    const unit =
      (row.unidad ?? row.unit ?? "").trim();

    if (!name || !unit) continue;

    await getPrisma().materialCatalog.upsert({
      where: { name },
      update: { unit },
      create: {
        id: randomUUID(),
        name,
        unit,
      },
    });
    count++;
  }
  return count;
}

/**
 * Ejecuta el seed del sistema.
 * @param prismaInstance - Opcional. Si se pasa (bootstrap), usa esta instancia y no desconecta.
 *   Si no se pasa (CLI), usa defaultPrisma y desconecta al final.
 */
export async function seedSystem(
  prismaInstance?: PrismaClient
): Promise<void> {
  const isBootstrap = prismaInstance != null;
  if (prismaInstance) _activePrisma = prismaInstance;

  try {
    if (!fs.existsSync(DATA_DIR)) {
      throw new Error(`Directorio data no encontrado: ${DATA_DIR}`);
    }

    if (isBootstrap) {
      await Promise.all([
        importClauses(),
        importClausesLaboral(),
        importArchetypes(),
        importVariables(),
        importContractArchetypesLaboral(),
        importContractTemplatesLaboral(),
        importClauseVariablesLaboral(),
        importQuickContractSections(),
        importQuickContractVariables(),
        importQuickContractClauses(),
        importQuickContractForm(),
        importMaterials(),
      ]);
      return;
    }

    console.log("📥 Importando datos del sistema desde:", DATA_DIR);
    const [
      clauses,
      clausesLaboral,
      archetypes,
      variables,
      archLaboral,
      tmplLaboral,
      varLaboral,
      sections,
      qcVars,
      qcClauses,
      qcForm,
      materials,
    ] = await Promise.all([
      importClauses(),
      importClausesLaboral(),
      importArchetypes(),
      importVariables(),
      importContractArchetypesLaboral(),
      importContractTemplatesLaboral(),
      importClauseVariablesLaboral(),
      importQuickContractSections(),
      importQuickContractVariables(),
      importQuickContractClauses(),
      importQuickContractForm(),
      importMaterials(),
    ]);

    console.log("\n✅ Resultados de importación:");
    console.log(`   Imported ${clauses} clauses (obra)`);
    console.log(`   Imported ${clausesLaboral} clauses (laboral)`);
    console.log(`   Imported ${archetypes} archetypes`);
    console.log(`   Imported ${variables} variables`);
    console.log(`   Imported ${archLaboral} archetypes (laboral)`);
    console.log(`   Imported ${tmplLaboral} templates (laboral)`);
    console.log(`   Imported ${varLaboral} variables (laboral)`);
    console.log(`   Imported ${sections} quick contract sections`);
    console.log(`   Imported ${qcVars} quick contract variables`);
    console.log(`   Imported ${qcClauses} quick contract clauses`);
    console.log(`   Imported ${qcForm} quick contract form fields`);
    console.log(`   Imported ${materials} materials`);
    console.log("\n🎉 Seed completado correctamente.");
  } finally {
    _activePrisma = null;
    if (!isBootstrap) {
      await defaultPrisma.$disconnect();
    }
  }
}

if (require.main === module) {
  seedSystem().catch((err) => {
    console.error("❌ Error durante la importación:", err);
    throw err;
  });
}
