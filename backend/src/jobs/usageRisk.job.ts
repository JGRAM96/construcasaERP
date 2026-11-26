import { Prisma } from "@prisma/client";
import { prisma } from "../core/db/prisma";
import { runSystemRawQueryAsync } from "../core/db/prismaRawQueryGuard";
import { sendAdminAlert } from "../core/alerts/adminAlert";

type Row = { name: string };

/**
 * Orgs con suscripción no activa y actividad (proyecto o nómina). Máx. 100; una alerta por org.
 */
export async function runUsageRiskAlerts(): Promise<{
  alerted: number;
  processed: number;
}> {
  const rows = await runSystemRawQueryAsync(async () => {
    return prisma.$queryRaw<Row[]>(Prisma.sql`
    SELECT o.name
    FROM organizations o
    WHERE o.subscription_status IS DISTINCT FROM 'active'
    AND (
      EXISTS (SELECT 1 FROM projects p WHERE p.organization_id = o.id)
      OR EXISTS (
        SELECT 1 FROM payrolls pr
        INNER JOIN projects p ON p.id = pr.project_id
        WHERE p.organization_id = o.id
      )
    )
    ORDER BY o.name ASC
    LIMIT 100
  `);
  });

  for (const r of rows) {
    sendAdminAlert(`Org ${r.name} usando sistema sin pagar`);
  }
  return { processed: rows.length, alerted: rows.length };
}
