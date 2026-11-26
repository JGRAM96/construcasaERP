/**
 * Script de importación de datos para Contrato Rápido (Modo 1)
 * Ejecutar: npx ts-node scripts/importQuickContract.ts
 *
 * Lee:
 * - data/contract_template_sections.csv → QuickContractSection
 * - data/contract_template_clauses.csv → QuickContractClause
 * - data/contract_template_variables.csv → QuickContractVariable
 * - data/quick_contract_form.csv → QuickContractFormField
 */

import * as fs from 'fs';
import * as path from 'path';
import csv from 'csv-parser';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const DATA_DIR = path.join(__dirname, '..', 'data');

const CSV_OPTIONS = {
  separator: ',',
  mapHeaders: ({ header }: { header: string }) =>
    header.replace(/^\uFEFF/, '').trim(),
  mapValues: ({ value }: { value: string }) => value.trim(),
};

function readCsv<T>(
  filePath: string,
  parser: (row: Record<string, string>) => T | null
): Promise<T[]> {
  if (!fs.existsSync(filePath)) {
    console.warn(`⚠️  No se encontró ${path.basename(filePath)}, omitiendo...`);
    return Promise.resolve([]);
  }
  const rows: T[] = [];
  return new Promise((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv(CSV_OPTIONS))
      .on('data', (row: Record<string, string>) => {
        const parsed = parser(row);
        if (parsed) rows.push(parsed);
      })
      .on('end', () => resolve(rows))
      .on('error', reject);
  });
}

async function importSections(): Promise<number> {
  const filePath = path.join(DATA_DIR, 'contract_template_sections.csv');
  console.log('  Leyendo:', filePath);
  const rows = await readCsv(filePath, (row) => {
    const sectionCode = (row.section_code ?? row['section_code'] ?? '').trim();
    if (!sectionCode) return null;
    const order = parseInt(row.order ?? '0', 10) || 0;
    return {
      sectionCode,
      sectionTitle: (row.section_title ?? row['section_title'] ?? '').trim(),
      order,
    };
  });
  for (const row of rows) {
    await prisma.quickContractSection.upsert({
      where: { sectionCode: row.sectionCode },
      update: { sectionTitle: row.sectionTitle, order: row.order },
      create: row,
    });
  }
  return rows.length;
}

async function importClauses(): Promise<number> {
  const filePath = path.join(DATA_DIR, 'contract_template_clauses.csv');
  console.log('  Leyendo:', filePath);
  const rows = await readCsv(filePath, (row) => {
    const clauseCode = (row.clause_code ?? row['clause_code'] ?? '').trim();
    if (!clauseCode) return null;
    const order = parseInt(row.order ?? '0', 10) || 0;
    return {
      clauseCode,
      sectionCode: (row.section_code ?? row['section_code'] ?? '').trim(),
      clauseTitle: (row.clause_title ?? row['clause_title'] ?? '').trim(),
      clauseText: (row.clause_text ?? row['clause_text'] ?? '').trim(),
      order,
    };
  });
  for (const row of rows) {
    await prisma.quickContractClause.upsert({
      where: { clauseCode: row.clauseCode },
      update: {
        sectionCode: row.sectionCode,
        clauseTitle: row.clauseTitle,
        clauseText: row.clauseText,
        order: row.order,
      },
      create: row,
    });
  }
  return rows.length;
}

async function importVariables(): Promise<number> {
  const filePath = path.join(DATA_DIR, 'contract_template_variables.csv');
  const rows = await readCsv(filePath, (row) => {
    const variable = (row.variable ?? '').trim();
    if (!variable) return null;
    return {
      variable,
      label: (row.label ?? '').trim() || variable,
      type: (row.type ?? 'text').trim(),
      source: (row.source ?? 'form').trim(),
    };
  });
  for (const row of rows) {
    await prisma.quickContractVariable.upsert({
      where: { variable: row.variable },
      update: { label: row.label, type: row.type, source: row.source },
      create: row,
    });
  }
  return rows.length;
}

async function importFormFields(): Promise<number> {
  const filePath = path.join(DATA_DIR, 'quick_contract_form.csv');
  const rows = await readCsv(filePath, (row) => {
    const field = (row.field ?? '').trim();
    if (!field) return null;
    const required =
      (row.required ?? '').toString().toLowerCase() === 'true' ||
      (row.required ?? '') === '1';
    const step = parseInt(row.step ?? '1', 10) || 1;
    return {
      field,
      label: (row.label ?? '').trim() || field,
      type: (row.type ?? 'text').trim(),
      required,
      step,
      placeholder: (row.placeholder ?? '').trim() || null,
    };
  });
  for (const row of rows) {
    await prisma.quickContractFormField.upsert({
      where: { field: row.field },
      update: {
        label: row.label,
        type: row.type,
        required: row.required,
        step: row.step,
        placeholder: row.placeholder,
      },
      create: row,
    });
  }
  return rows.length;
}

export async function runImportQuickContract(): Promise<{
  sections: number;
  clauses: number;
  variables: number;
  formFields: number;
}> {
  console.log('🗑️  Eliminando datos existentes...');
  await prisma.quickContractClause.deleteMany();
  await prisma.quickContractSection.deleteMany();
  await prisma.quickContractVariable.deleteMany();
  await prisma.quickContractFormField.deleteMany();

  const sections = await importSections();
  const clauses = await importClauses();
  const variables = await importVariables();
  const formFields = await importFormFields();

  console.log('SECTIONS IMPORTED:', sections);
  console.log('CLAUSES IMPORTED:', clauses);

  return { sections, clauses, variables, formFields };
}

async function main(): Promise<void> {
  console.log('📥 Iniciando importación de Contrato Rápido...\n');
  try {
    const { sections, clauses, variables, formFields } =
      await runImportQuickContract();
    console.log(`✅ QuickContractSection: ${sections} registros`);
    console.log(`✅ QuickContractClause: ${clauses} registros`);
    console.log(`✅ QuickContractVariable: ${variables} registros`);
    console.log(`✅ QuickContractFormField: ${formFields} registros`);
    console.log('\n🎉 Importación de Contrato Rápido completada.');
  } catch (error) {
    console.error('❌ Error durante la importación:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main();
}
