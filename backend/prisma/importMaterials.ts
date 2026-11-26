/**
 * Script de importación de materiales desde CSV hacia MaterialCatalog
 * Ejecutar: npx ts-node prisma/importMaterials.ts
 *
 * Lee: data/materials.csv
 * CSV format: name,unit (también acepta nombre,unidad)
 *
 * Ejemplo:
 *   cemento gris,bulto
 *   arena,m3
 *   varilla 3/8,pieza
 */

import * as fs from 'fs';
import * as path from 'path';
import csv from 'csv-parser';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// data/ está en la raíz del proyecto
const CSV_PATH = path.resolve(__dirname, '..', '..', 'data', 'materials.csv');

const CSV_OPTIONS = {
  mapHeaders: ({ header }: { header: string }) =>
    header.replace(/^\uFEFF/, '').trim(),
  mapValues: ({ value }: { value: string }) =>
    typeof value === 'string' ? value.trim() : value,
};

function getRowName(row: Record<string, string>): string {
  return (row.name ?? row.nombre ?? '').trim();
}

function getRowUnit(row: Record<string, string>): string {
  return (row.unit ?? row.unidad ?? '').trim();
}

async function main(): Promise<void> {
  if (!fs.existsSync(CSV_PATH)) {
    console.error(`❌ No se encontró el archivo: ${CSV_PATH}`);
    process.exit(1);
  }

  const rows: Array<{ name: string; unit: string }> = [];

  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(CSV_PATH)
      .pipe(csv(CSV_OPTIONS))
      .on('data', (row: Record<string, string>) => {
        const name = getRowName(row);
        const unit = getRowUnit(row);
        if (!name) return;

        rows.push({ name, unit: unit || 'pieza' });
      })
      .on('end', resolve)
      .on('error', reject);
  });

  let count = 0;
  for (const { name, unit } of rows) {
    await prisma.materialCatalog.upsert({
      where: { name },
      update: { unit },
      create: { name, unit },
    });
    count++;
  }

  console.log(`✅ Importados ${count} materiales en MaterialCatalog`);
}

main()
  .catch((e) => {
    console.error('❌ Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
