/**
 * Seed de plantillas de contrato para el Constructor de Contratos de Obra México
 * Usa códigos de cláusula normalizados (DEC, OBJ, PAG, etc.)
 *
 * NO se ejecuta en el arranque, a propósito: contra el catálogo actual (data/clauses.csv)
 * dos códigos no existen (FIR-001, PAG-007) y faltan más de 30 cláusulas marcadas OBL en
 * data/archetypes.csv. Sin plantilla, el ensamblador usa todas las cláusulas del tipo.
 * Requiere revisión legal antes de usarse. Ojo: borra las plantillas existentes.
 */

import type { PrismaClient } from '@prisma/client';

const CONTRACT_TEMPLATES = [
  {
    templateName: 'Precio alzado estándar',
    contractType: 'precio_alzado',
    clauseCodes: [
      'DEC-001', 'DEC-003', 'DEC-005', 'OBJ-001', 'OBJ-008', 'OBJ-009',
      'PAG-001', 'PAG-004', 'PAG-005', 'PAG-008', 'PLA-001', 'PLA-002',
      'PLA-004', 'OBL-001', 'OBL-002', 'OBL-003', 'OBL-005', 'TAD-001',
      'TAD-002', 'RES-001', 'GAR-001', 'PEN-001', 'SYT-001', 'SOL-001',
      'DIS-001', 'FIR-001',
    ],
  },
  {
    templateName: 'Administración de obra',
    contractType: 'administracion',
    clauseCodes: [
      'DEC-001', 'DEC-003', 'OBJ-002', 'OBJ-008', 'OBJ-009', 'PAG-002',
      'PAG-005', 'PAG-009', 'PAG-010', 'PLA-001', 'PLA-002', 'PLA-004',
      'OBL-001', 'OBL-003', 'OBL-006', 'OBL-011', 'TAD-001', 'TAD-002',
      'RES-002', 'GAR-001', 'PEN-001', 'SYT-001', 'SOL-001', 'DIS-001',
      'FIR-001',
    ],
  },
  {
    templateName: 'Remodelación estándar',
    contractType: 'remodelacion',
    clauseCodes: [
      'DEC-001', 'DEC-003', 'DEC-005', 'OBJ-005', 'OBJ-008', 'OBJ-010',
      'PAG-001', 'PAG-004', 'PAG-007', 'PLA-001', 'PLA-002', 'PLA-004',
      'OBL-001', 'OBL-002', 'OBL-014', 'TAD-001', 'TAD-002', 'RES-001',
      'GAR-001', 'PEN-001', 'SYT-001', 'SOL-001', 'DIS-001', 'FIR-001',
    ],
  },
];

export async function seedTemplates(prisma: PrismaClient): Promise<void> {
  await prisma.contractTemplate.deleteMany();

  for (const template of CONTRACT_TEMPLATES) {
    await prisma.contractTemplate.upsert({
      where: { contractType: template.contractType },
      update: { templateName: template.templateName, clauseCodes: template.clauseCodes },
      create: template,
    });
  }

  console.log(`✅ ${CONTRACT_TEMPLATES.length} plantillas de contrato insertadas/actualizadas`);
}
