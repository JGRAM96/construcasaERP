/**
 * Materials Catalog Service
 * Search and manage material catalog entries.
 */

import { prisma } from '../../core/db/prisma';

export async function searchMaterials(
  query: string,
  limit = 10
): Promise<Array<{ name: string; unit: string }>> {
  const trimmed = query?.trim();
  if (!trimmed) return [];

  const materials = await prisma.materialCatalog.findMany({
    where: {
      name: {
        contains: trimmed,
        mode: 'insensitive',
      },
    },
    take: limit,
    select: { name: true, unit: true },
  });

  return materials;
}
