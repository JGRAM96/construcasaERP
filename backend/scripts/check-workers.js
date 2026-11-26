/**
 * Diagnóstico de trabajadores por organización (sin SQL raw).
 * Uso: node scripts/check-workers.js <organizationId>
 *    o ORGANIZATION_ID=<uuid> node scripts/check-workers.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const organizationId =
    process.env.ORGANIZATION_ID || process.argv[2];
  if (!organizationId || !String(organizationId).trim()) {
    console.error(
      'Uso: ORGANIZATION_ID=<uuid> node scripts/check-workers.js\n' +
        '  o: node scripts/check-workers.js <organizationId>'
    );
    process.exit(1);
  }

  const count = await prisma.worker.count({
    where: { organizationId: String(organizationId).trim() },
  });
  console.log('workers WHERE organization_id =', organizationId);
  console.log('count:', count);

  const rows = await prisma.worker.findMany({
    where: { organizationId: String(organizationId).trim() },
    take: 5,
    select: {
      id: true,
      name: true,
      assignments: { select: { projectId: true } },
    },
  });

  if (rows.length > 0) {
    console.log('\nMuestra (máx 5):');
    console.log(JSON.stringify(rows, null, 2));
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
