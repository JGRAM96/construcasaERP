/**
 * Seed principal para el Constructor de Contratos de Obra México
 *
 * Orden: 1) Importar datos legales desde CSV 2) Seed de plantillas
 * Las cláusulas provienen de data/clauses.csv (ejecutar importLegalData si falta).
 */

import { PrismaClient } from '@prisma/client';
import { runImportLegalData } from '../scripts/importLegalData';
import { seedTemplates } from './seedTemplates';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Importando datos legales desde CSV...');
  await runImportLegalData();

  console.log('🌱 Ejecutando seed de plantillas de contrato...');
  await seedTemplates(prisma);
  console.log('✅ Seed completado');
}

main()
  .catch((e) => {
    console.error('❌ Error en seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
