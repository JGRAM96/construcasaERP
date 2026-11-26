"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";

type OverviewOrder = {
  orderId: string;
  projectId: string;
  projectName: string;
  orderDate: string;
  status: string;
  totalAmount: number | null;
  invoiceUrl: string | null;
};

type MaterialTotal = {
  materialName: string;
  unit: string;
  totalQuantity: number;
};

type AveragePriceRow = {
  materialName: string;
  unit: string;
  averageUnitPrice: number;
  orderCount: number;
};

type OverviewResponse = {
  orders: OverviewOrder[];
  materialTotals: MaterialTotal[];
  averagePrices: AveragePriceRow[];
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("es-MX", { dateStyle: "medium" });
}

function formatMoney(n: number | null): string {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 2,
  }).format(n);
}

const STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente",
  approved: "Aprobado",
  purchased: "Comprado",
  invoiced: "Facturado",
};

export default function MaterialsOverviewPage() {
  const router = useAppRouter();
  const { permissions: p, loading: permLoading } = usePermissions();
  const { organizationId } = useUserRole();
  const canView = p.orders.canView;
  const apiOpts = useMemo(
    () => getApiOptions(organizationId),
    [organizationId]
  );

  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const autoFetchedOrgIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (permLoading) return;
    if (!canView) router.replace("/dashboard");
  }, [permLoading, canView, router]);

  const load = useCallback(async () => {
    if (!organizationId || !canView) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<OverviewResponse>(
        "/materials/overview",
        apiOpts
      );
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [organizationId, canView, apiOpts]);

  useEffect(() => {
    if (permLoading) return;
    if (!organizationId || !canView) {
      autoFetchedOrgIdRef.current = null;
      setLoading(false);
      return;
    }
    if (autoFetchedOrgIdRef.current === organizationId) return;
    autoFetchedOrgIdRef.current = organizationId;
    void load();
  }, [permLoading, organizationId, canView, load]);

  if (permLoading || !canView) {
    return (
      <div className="max-w-6xl mx-auto p-4">
        <p className="text-tuvia-dark/60 text-center py-12">Cargando…</p>
      </div>
    );
  }

  const empty =
    !loading && data && data.orders.length === 0;

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-tuvia-dark">Materiales</h1>
        <p className="text-sm text-tuvia-dark/60 mt-0.5">
          Montos por pedido según la compra registrada. Totales de cantidad solo en pedidos
          comprados. Los precios promedio usan únicamente pedidos con una sola línea de
          material (costo unitario = monto total ÷ cantidad).
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="shrink-0 px-3 py-1.5 rounded-md bg-white border border-red-300 text-red-800 text-sm font-medium hover:bg-red-100 disabled:opacity-50"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Sección 1: Pedidos */}
      <section className="space-y-3">
        <h2 className="text-lg font-medium text-tuvia-dark">1. Pedidos</h2>
        <p className="text-sm text-tuvia-dark/55">
          Vista operativa: una fila por pedido. El monto total corresponde a la compra
          asociada, sin repartir entre líneas.
        </p>
        <CardContainer>
          {loading ? (
            <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
          ) : empty ? (
            <p className="text-tuvia-dark/60 py-8 text-center">
              No hay pedidos de material en esta organización.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-tuvia-dark/70">
                    <th className="pb-3 pr-3 font-medium whitespace-nowrap">Fecha</th>
                    <th className="pb-3 pr-3 font-medium">Estado</th>
                    <th className="pb-3 pr-3 font-medium text-right">Monto total</th>
                    <th className="pb-3 font-medium">Factura</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.orders.map((row) => (
                    <tr key={row.orderId} className="border-b border-slate-100">
                      <td className="py-2.5 pr-3 text-tuvia-dark/80 align-top">
                        <div className="whitespace-nowrap">{formatDate(row.orderDate)}</div>
                        <div className="text-xs text-tuvia-dark/50 mt-0.5">
                          <AppLink
                            href={`/projects/${row.projectId}/orders`}
                            className="text-tuvia-primary hover:underline"
                          >
                            {row.projectName}
                          </AppLink>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-tuvia-dark/70 align-top">
                        {STATUS_LABEL[row.status] ?? row.status}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums font-medium text-tuvia-dark align-top">
                        {formatMoney(row.totalAmount)}
                      </td>
                      <td className="py-2.5 align-top">
                        {row.invoiceUrl ? (
                          <SecureStoragePdfLink
                            href={row.invoiceUrl}
                            organizationId={organizationId}
                            className="text-tuvia-primary hover:underline"
                          >
                            Ver factura
                          </SecureStoragePdfLink>
                        ) : (
                          <span className="text-tuvia-dark/45">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContainer>
      </section>

      {/* Sección 2: Totales por material */}
      <section className="space-y-3">
        <h2 className="text-lg font-medium text-tuvia-dark">2. Totales por material</h2>
        <p className="text-sm text-tuvia-dark/55">
          Suma de cantidades en pedidos que ya tienen compra registrada (mismo nombre y
          unidad).
        </p>
        <CardContainer>
          {loading ? (
            <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
          ) : !data || data.materialTotals.length === 0 ? (
            <p className="text-tuvia-dark/60 py-8 text-center">
              No hay cantidades acumuladas aún (compras registradas con líneas de pedido).
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-tuvia-dark/70">
                    <th className="pb-3 pr-3 font-medium">Material</th>
                    <th className="pb-3 pr-3 font-medium">Unidad</th>
                    <th className="pb-3 font-medium text-right">Cantidad total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.materialTotals.map((row) => (
                    <tr
                      key={`${row.materialName}-${row.unit}`}
                      className="border-b border-slate-100"
                    >
                      <td className="py-2.5 pr-3 text-tuvia-dark">{row.materialName}</td>
                      <td className="py-2.5 pr-3 text-tuvia-dark/80">{row.unit}</td>
                      <td className="py-2.5 text-right tabular-nums font-medium text-tuvia-dark">
                        {row.totalQuantity.toLocaleString("es-MX", {
                          maximumFractionDigits: 4,
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContainer>
      </section>

      {/* Sección 3: Precios promedio */}
      <section className="space-y-3">
        <h2 className="text-lg font-medium text-tuvia-dark">3. Precios promedio</h2>
        <p className="text-sm text-tuvia-dark/55">
          Solo pedidos con exactamente una línea de material y compra registrada. Por cada
          pedido: precio unitario implícito = monto total ÷ cantidad. El promedio es la media
          aritmética de esos valores por material (misma unidad).
        </p>
        <CardContainer>
          {loading ? (
            <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
          ) : !data || data.averagePrices.length === 0 ? (
            <p className="text-tuvia-dark/60 py-8 text-center">
              No hay datos para promedio (se necesitan pedidos de un solo ítem con compra).
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-tuvia-dark/70">
                    <th className="pb-3 pr-3 font-medium">Material</th>
                    <th className="pb-3 pr-3 font-medium">Unidad</th>
                    <th className="pb-3 pr-3 font-medium text-right">Precio promedio</th>
                    <th className="pb-3 font-medium text-right">Pedidos en muestra</th>
                  </tr>
                </thead>
                <tbody>
                  {data.averagePrices.map((row) => (
                    <tr
                      key={`avg-${row.materialName}-${row.unit}`}
                      className="border-b border-slate-100"
                    >
                      <td className="py-2.5 pr-3 text-tuvia-dark">{row.materialName}</td>
                      <td className="py-2.5 pr-3 text-tuvia-dark/80">{row.unit}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums font-medium text-tuvia-dark">
                        {formatMoney(row.averageUnitPrice)}
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-tuvia-dark/70">
                        {row.orderCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContainer>
      </section>
    </div>
  );
}
