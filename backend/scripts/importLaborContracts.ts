/**
 * Script de importación de datos legales laborales desde CSV
 * Ejecutar: npx ts-node scripts/importLaborContracts.ts
 * (desde el directorio backend, con DATABASE_URL configurado)
 *
 * Lee:
 * - data/clauses_laboral.csv → tabla Clause
 * - data/clause_variables_laboral.csv → tabla ClauseVariableLaboral
 * - data/contract_templates_laboral.csv → tabla ContractTemplateLaboral
 * - data/contract_archetypes_laboral.csv → tabla ContractArchetypeLaboral
 *
 * Usa upsert para evitar duplicados y soportar reimportación idempotente.
 */

import * as fs from "fs";
import * as path from "path";
import csv from "csv-parser";
import 'dotenv/config'
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// data/ está en la raíz del proyecto (gen-cont/data), backend/scripts sube dos niveles
const DATA_DIR = path.resolve(__dirname, "..", "..", "data");

const CSV_OPTIONS = {
  mapHeaders: ({ header }: { header: string }) =>
    header.replace(/^\uFEFF/, "").trim(),
  mapValues: ({ value }: { value: string }) =>
    typeof value === "string" ? value.trim() : value,
};

function normalizeTypeSat(val: string | undefined): string | null {
  if (!val || !val.trim()) return null;
  const v = val.trim().toLowerCase().replace(/\s+/g, "_");
  if (v === "persona_fisica" || v === "persona_física") return "persona_fisica";
  if (v === "persona_moral") return "persona_moral";
  return v;
}

function readCsv<T>(filePath: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(filePath)) {
      reject(new Error(`Archivo no encontrado: ${filePath}`));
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

async function importClauses(): Promise<{ inserted: number; updated: number }> {
  const filePath = path.join(DATA_DIR, "clauses_laboral.csv");
  const rawRows = await readCsv<Record<string, string>>(filePath);

  const rows = rawRows
    .map((row) => {
      const clauseCode = (row.clauseCode ?? row.clause_code ?? "").trim();
      if (!clauseCode) return null;

      const contractTypesRaw = (row.contractTypes ?? row.contract_types ?? "").trim();
      const contractTypes = contractTypesRaw
        .split(",")
        .map((s: string) => s.trim())
        .filter(Boolean);

      const clauseText = (row.clauseText ?? row.clause_text ?? "").trim();
      const typeSat = normalizeTypeSat(row.typeSat ?? row.type_sat);
      const resumeRaw = (row.resume ?? "").trim();
      const resume = resumeRaw || null;

      return {
        clauseCode,
        category: (row.category ?? "").trim(),
        title: (row.title ?? "").trim(),
        contractTypes,
        clauseText,
        typeSat,
        resume,
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);

  let inserted = 0;
  let updated = 0;

  for (const row of rows) {
    const existing = await prisma.clause.findUnique({
      where: { clauseCode: row.clauseCode },
    });

    await prisma.clause.upsert({
      where: { clauseCode: row.clauseCode },
      update: {
        category: row.category,
        title: row.title,
        clauseText: row.clauseText,
        contractTypes: row.contractTypes,
        typeSat: row.typeSat,
        resume: row.resume,
      },
      create: {
        clauseCode: row.clauseCode,
        category: row.category,
        title: row.title,
        clauseText: row.clauseText,
        contractTypes: row.contractTypes,
        typeSat: row.typeSat,
        resume: row.resume,
      },
    });

    if (existing) updated++;
    else inserted++;
  }

  return { inserted, updated };
}

async function importClauseVariablesLaboral(): Promise<{
  createdVariables: number;
  skippedVariables: number;
}> {
  const filePath = path.join(DATA_DIR, "clause_variables_laboral.csv");
  const rawRows = await readCsv<Record<string, string>>(filePath);

  const variables = rawRows
    .map((row) => {
      const variableRaw = row.variable ?? "";
      const variable = variableRaw.replace(/[{}]/g, "").trim();
      if (!variable) return null;

      const label = (row.label ?? "").trim() || variable;
      return { variable, label };
    })
    .filter((r): r is { variable: string; label: string } => r !== null);

  if (variables.length === 0) {
    return { createdVariables: 0, skippedVariables: 0 };
  }

  const result = await prisma.clauseVariableLaboral.createMany({
    data: variables,
    skipDuplicates: true,
  });

  const createdVariables = result.count;
  const skippedVariables = variables.length - createdVariables;

  return { createdVariables, skippedVariables };
}

async function importContractTemplatesLaboral(): Promise<{
  inserted: number;
  updated: number;
}> {
  const filePath = path.join(DATA_DIR, "contract_templates_laboral.csv");
  const rawRows = await readCsv<Record<string, string>>(filePath);

  const rows = rawRows
    .map((row) => {
      const contractType = (row.contractType ?? row.contract_type ?? "").trim();
      if (!contractType) return null;

      const clauseCodesRaw = row.clauseCodes ?? row.clause_codes ?? "";
      const clauseCodes = clauseCodesRaw
        .split(",")
        .map((s: string) => s.trim())
        .filter(Boolean);

      const templateName =
        (row.templateName ?? row.template_name ?? "").trim() ||
        `Plantilla laboral ${contractType}`;

      return { contractType, clauseCodes, templateName };
    })
    .filter(
      (r): r is { contractType: string; clauseCodes: string[]; templateName: string } =>
        r !== null
    );

  let inserted = 0;
  let updated = 0;

  for (const row of rows) {
    const existing = await prisma.contractTemplateLaboral.findUnique({
      where: { contractType: row.contractType },
    });

    await prisma.contractTemplateLaboral.upsert({
      where: { contractType: row.contractType },
      update: {
        templateName: row.templateName,
        clauseCodes: row.clauseCodes,
      },
      create: {
        contractType: row.contractType,
        templateName: row.templateName,
        clauseCodes: row.clauseCodes,
      },
    });

    if (existing) updated++;
    else inserted++;
  }

  return { inserted, updated };
}

async function importContractArchetypesLaboral(): Promise<{
  inserted: number;
  updated: number;
}> {
  const filePath = path.join(DATA_DIR, "contract_archetypes_laboral.csv");
  const rawRows = await readCsv<Record<string, string>>(filePath);

  const rows = rawRows
    .map((row) => {
      const contractType = (row.contractType ?? row.contract_type ?? "").trim();
      const clauseCode = (row.clauseCode ?? row.clause_code ?? "").trim();
      const status = (row.status ?? "").trim();

      if (!contractType || !clauseCode || !status) return null;

      return { contractType, clauseCode, status };
    })
    .filter(
      (r): r is { contractType: string; clauseCode: string; status: string } =>
        r !== null
    );

  let inserted = 0;
  let updated = 0;

  for (const row of rows) {
    const existing = await prisma.contractArchetypeLaboral.findUnique({
      where: {
        clauseCode_contractType: {
          clauseCode: row.clauseCode,
          contractType: row.contractType,
        },
      },
    });

    await prisma.contractArchetypeLaboral.upsert({
      where: {
        clauseCode_contractType: {
          clauseCode: row.clauseCode,
          contractType: row.contractType,
        },
      },
      update: { status: row.status },
      create: {
        clauseCode: row.clauseCode,
        contractType: row.contractType,
        status: row.status,
      },
    });

    if (existing) updated++;
    else inserted++;
  }

  return { inserted, updated };
}

export async function runImportLaborContracts(): Promise<{
  clauses: { inserted: number; updated: number };
  clauseVariablesLaboral: { createdVariables: number; skippedVariables: number };
  contractTemplatesLaboral: { inserted: number; updated: number };
  contractArchetypesLaboral: { inserted: number; updated: number };
}> {
  const clauses = await importClauses();
  const clauseVariablesLaboral = await importClauseVariablesLaboral();
  const contractTemplatesLaboral = await importContractTemplatesLaboral();
  const contractArchetypesLaboral = await importContractArchetypesLaboral();

  return {
    clauses,
    clauseVariablesLaboral,
    contractTemplatesLaboral,
    contractArchetypesLaboral,
  };
}

async function main(): Promise<void> {
  console.log("📥 Iniciando importación de contratos laborales...\n");
  console.log(`📂 Directorio de datos: ${DATA_DIR}\n`);

  try {
    const result = await runImportLaborContracts();

    console.log("--- Resultados ---");
    console.log(
      `Clause: ${result.clauses.inserted} nuevos, ${result.clauses.updated} actualizados`
    );
    console.log(
      `ClauseVariableLaboral: ${result.clauseVariablesLaboral.createdVariables} creadas, ${result.clauseVariablesLaboral.skippedVariables} omitidas (ya existían)`
    );
    console.log(
      `ContractTemplateLaboral: ${result.contractTemplatesLaboral.inserted} nuevos, ${result.contractTemplatesLaboral.updated} actualizados`
    );
    console.log(
      `ContractArchetypeLaboral: ${result.contractArchetypesLaboral.inserted} nuevos, ${result.contractArchetypesLaboral.updated} actualizados`
    );

    const totalInserts =
      result.clauses.inserted +
      result.clauseVariablesLaboral.createdVariables +
      result.contractTemplatesLaboral.inserted +
      result.contractArchetypesLaboral.inserted;
    const totalUpdates =
      result.clauses.updated +
      result.contractTemplatesLaboral.updated +
      result.contractArchetypesLaboral.updated;

    console.log("\n🎉 Importación completada.");
    console.log(
      `   Total: ${totalInserts} registros insertados, ${totalUpdates} actualizados (reimportación).`
    );
  } catch (error) {
    console.error("❌ Error durante la importación:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main();
}
