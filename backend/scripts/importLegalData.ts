/**
 * Script de importación de datos legales desde CSV
 * Ejecutar: npx ts-node scripts/importLegalData.ts
 *
 * Lee:
 * - data/clauses.csv → tabla Clause
 * - data/clause_code_resume.csv → columna Clause.resume
 * - data/variables.csv → tabla ClauseVariable
 * - data/archetypes.csv → tabla ContractArchetype
 */

import * as fs from 'fs';
import * as path from 'path';
import csv from 'csv-parser';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const DATA_DIR = path.join(__dirname, '..', 'data');

/** Configuración para CSV con coma como delimitador y soporte UTF-8 BOM en encabezados */
const CSV_OPTIONS = {
  separator: ',',
  mapHeaders: ({ header }: { header: string }) =>
    header.replace(/^\uFEFF/, '').trim(),
  mapValues: ({ value }: { value: string }) => value.trim(),
};

/** Normaliza type_sat del CSV a formato estándar */
function normalizeTypeSat(val: string | undefined): string | null {
  if (!val || !val.trim()) return null;
  const v = val.trim().toLowerCase().replace(/\s+/g, '_');
  if (v === 'persona_fisica' || v === 'persona_física') return 'persona_fisica';
  if (v === 'persona_moral') return 'persona_moral';
  return v;
}

/** Normaliza variable: quita {{ }} si existen */
function normalizeVariable(val: string): string {
  const trimmed = val.trim();
  const match = trimmed.match(/^\{\{(.+)\}\}$/);
  return match ? match[1].trim() : trimmed;
}

/** Valor "no aplica" en arquetipos: —, -, vacío */
function isNotApplicable(val: string | undefined): boolean {
  if (!val || !val.trim()) return true;
  const v = val.trim();
  return v === '—' || v === '-' || v === '–' || v === '−';
}

async function importClauses(): Promise<number> {
  const filePath = path.join(DATA_DIR, 'clauses.csv');
  if (!fs.existsSync(filePath)) {
    console.warn('⚠️  No se encontró clauses.csv, omitiendo...');
    return 0;
  }

  const rows: Array<{
    clauseCode: string;
    category: string;
    title: string;
    contractTypes: string[];
    clauseText: string;
    typeSat: string | null;
  }> = [];

  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv(CSV_OPTIONS))
      .on('data', (row: Record<string, string>) => {
        const clauseCode = (row.clause_code ?? row['clause_code'] ?? '').trim();
        if (!clauseCode) return;

        const contractTypesRaw = row.contract_types ?? row['contract_types'] ?? '';
        const contractTypes = contractTypesRaw
          .split(',')
          .map((s: string) => s.trim())
          .filter(Boolean);

        rows.push({
          clauseCode,
          category: (row.category ?? '').trim(),
          title: (row.title ?? '').trim(),
          contractTypes,
          clauseText: (row.clause_text ?? row['clause_text'] ?? '').trim(),
          typeSat: normalizeTypeSat(row.type_sat ?? row['type_sat']),
        });
      })
      .on('end', resolve)
      .on('error', reject);
  });

  let count = 0;
  for (const row of rows) {
    await prisma.clause.upsert({
      where: { clauseCode: row.clauseCode },
      update: {
        category: row.category,
        title: row.title,
        clauseText: row.clauseText,
        contractTypes: row.contractTypes,
        typeSat: row.typeSat,
      },
      create: {
        clauseCode: row.clauseCode,
        category: row.category,
        title: row.title,
        clauseText: row.clauseText,
        contractTypes: row.contractTypes,
        typeSat: row.typeSat,
      },
    });
    count++;
  }
  return count;
}

async function importVariables(): Promise<number> {
  const filePath = path.join(DATA_DIR, 'variables.csv');
  if (!fs.existsSync(filePath)) {
    console.warn('⚠️  No se encontró variables.csv, omitiendo...');
    return 0;
  }

  const rows: Array<{ variable: string; label: string }> = [];

  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv(CSV_OPTIONS))
      .on('data', (row: Record<string, string>) => {
        const variableRaw = row.variable ?? '';
        const variableName = variableRaw.replace(/[{}]/g, '').trim();
        if (!variableName) return;

        const label = (row.nombre ?? '').trim() || variableName;
        rows.push({ variable: variableName, label });
      })
      .on('end', resolve)
      .on('error', reject);
  });

  let count = 0;
  for (const row of rows) {
    await prisma.clauseVariable.upsert({
      where: { variable: row.variable },
      update: { label: row.label },
      create: { variable: row.variable, label: row.label },
    });
    count++;
  }
  return count;
}

async function importClauseResumes(): Promise<number> {
  const filePath = path.join(DATA_DIR, 'clause_code_resume.csv');
  if (!fs.existsSync(filePath)) {
    console.warn('⚠️  No se encontró clause_code_resume.csv, omitiendo...');
    return 0;
  }

  const rows: Array<{ clauseCode: string; resume: string }> = [];

  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv(CSV_OPTIONS))
      .on('data', (row: Record<string, string>) => {
        const clauseCode = (row.clause_code ?? row['clause_code'] ?? '').trim();
        if (!clauseCode) return;

        const resume = (row.resume ?? '').trim();
        rows.push({ clauseCode, resume });
      })
      .on('end', resolve)
      .on('error', reject);
  });

  let count = 0;
  for (const row of rows) {
    try {
      await prisma.clause.update({
        where: { clauseCode: row.clauseCode },
        data: { resume: row.resume || null },
      });
      count++;
    } catch {
      // Clause might not exist yet; skip
    }
  }
  return count;
}

async function importArchetypes(): Promise<number> {
  const filePath = path.join(DATA_DIR, 'archetypes.csv');
  if (!fs.existsSync(filePath)) {
    console.warn('⚠️  No se encontró archetypes.csv, omitiendo...');
    return 0;
  }

  const csvColumns = [
    'precio_alzado',
    'administracion',
    'remodelacion',
    'obra_parcial',
    'servicios_tecnicos',
    'destajista',
    'subcontratista',
  ] as const;

  const rows: Array<{
    clauseCode: string;
    precioAlzado: string | null;
    administracion: string | null;
    remodelacion: string | null;
    obraParcial: string | null;
    serviciosTecnicos: string | null;
    destajista: string | null;
    subcontratista: string | null;
  }> = [];

  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(csv(CSV_OPTIONS))
      .on('data', (row: Record<string, string>) => {
        const clauseCode = (row.clause_code ?? row['clause_code'] ?? '').trim();
        if (!clauseCode) return;

        const getVal = (col: string) => {
          const val = row[col] ?? '';
          return isNotApplicable(val) ? null : val.trim();
        };

        rows.push({
          clauseCode,
          precioAlzado: getVal('precio_alzado'),
          administracion: getVal('administracion'),
          remodelacion: getVal('remodelacion'),
          obraParcial: getVal('obra_parcial'),
          serviciosTecnicos: getVal('servicios_tecnicos'),
          destajista: getVal('destajista'),
          subcontratista: getVal('subcontratista'),
        });
      })
      .on('end', resolve)
      .on('error', reject);
  });

  let count = 0;
  for (const row of rows) {
    await prisma.contractArchetype.upsert({
      where: { clauseCode: row.clauseCode },
      update: {
        precioAlzado: row.precioAlzado,
        administracion: row.administracion,
        remodelacion: row.remodelacion,
        obraParcial: row.obraParcial,
        serviciosTecnicos: row.serviciosTecnicos,
        destajista: row.destajista,
        subcontratista: row.subcontratista,
      },
      create: row,
    });
    count++;
  }
  return count;
}

export async function runImportLegalData(): Promise<{
  clauses: number;
  clauseResumes: number;
  variables: number;
  archetypes: number;
}> {
  const clauses = await importClauses();
  const clauseResumes = await importClauseResumes();
  const variables = await importVariables();
  const archetypes = await importArchetypes();
  return { clauses, clauseResumes, variables, archetypes };
}

async function main(): Promise<void> {
  console.log('📥 Iniciando importación de datos legales...\n');

  try {
    const { clauses, clauseResumes, variables, archetypes } = await runImportLegalData();
    console.log(`✅ Clauses: ${clauses} registros`);
    console.log(`✅ Clause resumes: ${clauseResumes} registros`);
    console.log(`✅ ClauseVariables: ${variables} registros`);
    console.log(`✅ ContractArchetypes: ${archetypes} registros`);
    console.log('\n🎉 Importación completada.');
  } catch (error) {
    console.error('❌ Error durante la importación:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Ejecutar solo si se invoca directamente (npx ts-node scripts/importLegalData.ts)
if (require.main === module) {
  main();
}
