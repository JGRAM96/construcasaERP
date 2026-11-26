/**
 * Vista consolidada de pedidos de material (organización).
 * - Pedidos: monto total e factura a nivel compra (sin repartir entre líneas).
 * - Totales por material: suma de cantidades solo en pedidos con compra registrada.
 * - Precio promedio: solo pedidos con exactamente un ítem; promedio aritmético del costo unitario implícito.
 */

import { Decimal } from '@prisma/client/runtime/library';
import { prisma } from '../../core/db/prisma';
import { serializeMoney } from '../../core/money/serializeMoney';

function moneyOrNull(value: Decimal | null | undefined): number | null {
  if (value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export type MaterialsOverviewOrderRow = {
  orderId: string;
  projectId: string;
  projectName: string;
  orderDate: string;
  status: string;
  totalAmount: number | null;
  invoiceUrl: string | null;
};

export type MaterialsOverviewMaterialTotal = {
  materialName: string;
  unit: string;
  totalQuantity: number;
};

export type MaterialsOverviewAveragePrice = {
  materialName: string;
  unit: string;
  /** Promedio aritmético de (monto compra / cantidad) por pedido de un solo ítem */
  averageUnitPrice: number;
  orderCount: number;
};

export type MaterialsOverviewResult = {
  orders: MaterialsOverviewOrderRow[];
  materialTotals: MaterialsOverviewMaterialTotal[];
  averagePrices: MaterialsOverviewAveragePrice[];
};

type MaterialKey = string;

function materialKey(materialName: string, unit: string): MaterialKey {
  return JSON.stringify([materialName, unit]);
}

function parseMaterialKey(key: MaterialKey): { materialName: string; unit: string } {
  const [materialName, unit] = JSON.parse(key) as [string, string];
  return { materialName, unit };
}

export async function listMaterialOrderLinesOverview(
  organizationId: string
): Promise<MaterialsOverviewResult> {
  const orders = await prisma.materialOrder.findMany({
    where: { project: { organizationId } },
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      status: true,
      createdAt: true,
      project: { select: { id: true, name: true } },
      items: {
        select: { materialName: true, unit: true, quantity: true },
      },
      purchase: {
        select: { totalAmount: true, invoiceUrl: true },
      },
    },
  });

  const overviewOrders: MaterialsOverviewOrderRow[] = orders.map((o) => ({
    orderId: o.id,
    projectId: o.project.id,
    projectName: o.project.name,
    orderDate: o.createdAt.toISOString(),
    status: o.status,
    totalAmount: moneyOrNull(o.purchase?.totalAmount ?? null),
    invoiceUrl: o.purchase?.invoiceUrl ?? null,
  }));

  const quantityByMaterial = new Map<MaterialKey, Decimal>();
  const priceSamplesByMaterial = new Map<MaterialKey, number[]>();

  for (const o of orders) {
    const purchase = o.purchase;
    if (!purchase) continue;

    const items = o.items;
    const totalAmt = new Decimal(purchase.totalAmount as Decimal);

    for (const it of items) {
      const key = materialKey(it.materialName, it.unit);
      const qty = new Decimal(it.quantity as Decimal);
      const prev = quantityByMaterial.get(key) ?? new Decimal(0);
      quantityByMaterial.set(key, prev.plus(qty));
    }

    if (items.length === 1) {
      const it = items[0];
      const qty = new Decimal(it.quantity as Decimal);
      if (qty.gt(0)) {
        const impliedUnit = serializeMoney(totalAmt.div(qty));
        const key = materialKey(it.materialName, it.unit);
        const arr = priceSamplesByMaterial.get(key) ?? [];
        arr.push(impliedUnit);
        priceSamplesByMaterial.set(key, arr);
      }
    }
  }

  const materialTotals: MaterialsOverviewMaterialTotal[] = Array.from(
    quantityByMaterial.entries()
  )
    .map(([key, qty]) => {
      const { materialName, unit } = parseMaterialKey(key);
      return {
        materialName,
        unit,
        totalQuantity: serializeMoney(qty),
      };
    })
    .sort((a, b) =>
      a.materialName.localeCompare(b.materialName, 'es', {
        sensitivity: 'base',
      }) || a.unit.localeCompare(b.unit, 'es', { sensitivity: 'base' })
    );

  const averagePrices: MaterialsOverviewAveragePrice[] = Array.from(
    priceSamplesByMaterial.entries()
  )
    .map(([key, samples]) => {
      const { materialName, unit } = parseMaterialKey(key);
      const sum = samples.reduce((a, b) => a + b, 0);
      const orderCount = samples.length;
      return {
        materialName,
        unit,
        averageUnitPrice: orderCount > 0 ? sum / orderCount : 0,
        orderCount,
      };
    })
    .filter((row) => row.orderCount > 0)
    .sort((a, b) =>
      a.materialName.localeCompare(b.materialName, 'es', {
        sensitivity: 'base',
      }) || a.unit.localeCompare(b.unit, 'es', { sensitivity: 'base' })
    );

  return {
    orders: overviewOrders,
    materialTotals,
    averagePrices,
  };
}
