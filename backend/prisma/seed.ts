/**
 * `prisma db seed` / `npx ts-node prisma/seed.ts`: carga los catálogos de data/.
 * La API ya lo hace sola al arrancar (src/system/bootstrapSystem.ts).
 */

import { PrismaClient } from '@prisma/client';
import { seedSystem } from '../src/system/seeds/importSystemData';

const prisma = new PrismaClient();

seedSystem(prisma, 'missing')
  .then((results) => {
    for (const r of results) console.log(`${r.table}: +${r.written} (${r.file})`);
  })
  .catch((e) => {
    console.error('Error en seed:', e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
