"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import { Package, Plus, ChevronRight } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { useProjectsListQuery } from "@/hooks/apiQueries";

type Project = { id: string; name: string };

type Order = {
  id: string;
  status: string;
  createdAt: string;
  project?: { id: string; name: string };
  items?: Array<{ materialName: string; quantity: number | string; unit: string }>;
};

function formatDate(s: string): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime())
    ? s
    : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
}

function statusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Pendiente";
    case "approved":
      return "Aprobado";
    case "purchased":
      return "Comprado";
    case "invoiced":
      return "Facturado";
    default:
      return status;
  }
}

export default function ComprasDashboardPage() {
  const router = useAppRouter();
  const { permissions: p, loading: permLoading } = usePermissions();
  const { organizationId } = useUserRole();
  const canUseComprasDashboard = p.orders.canView;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const { data: projectsRes, isPending: projectsPending } = useProjectsListQuery(
    organizationId
  );
  const projects: Project[] = (projectsRes?.projects as Project[] | undefined) ?? [];

  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (permLoading) return;
    if (!canUseComprasDashboard) {
      router.replace("/dashboard");
    }
  }, [permLoading, canUseComprasDashboard, router]);

  const loadData = useCallback(async () => {
    if (!organizationId || !canUseComprasDashboard) return;
    if (projectsPending && projects.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const projs = projects;
      const ordersRes = await Promise.all(
        projs.map((p) =>
          apiClient
            .get<{ orders: Order[] }>(`/projects/${p.id}/orders`, opts)
            .then((r) => ({ projectId: p.id, projectName: p.name, orders: r.orders ?? [] }))
        )
      );

      const ordersWithProject = ordersRes
        .flatMap(({ projectId, projectName, orders }) =>
          orders.map((o) => ({ ...o, project: { id: projectId, name: projectName } }))
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setAllOrders(ordersWithProject);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar");
    } finally {
      setLoading(false);
    }
  }, [organizationId, canUseComprasDashboard, opts, projects, projectsPending]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pedidosPendientes = allOrders.filter((o) => o.status === "pending").length;
  const pedidosAprobados = allOrders.filter((o) => o.status === "approved").length;
  const pedidosPorFacturar = allOrders.filter((o) => o.status === "purchased").length;

  const recentOrders = allOrders.slice(0, 8);
  const firstProjectId = projects[0]?.id;

  if (permLoading) {
    return (
      <div className="max-w-6xl mx-auto p-4">
        <p className="text-tuvia-dark/60 text-center py-12">Cargando…</p>
      </div>
    );
  }

  if (!canUseComprasDashboard) return null;

  if (!organizationId) {
    return (
      <div className="max-w-6xl mx-auto p-4">
        <p className="text-tuvia-dark/60 text-center py-12">Cargando…</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-xl font-semibold text-tuvia-dark">Dashboard Compras</h1>
          <p className="text-sm text-tuvia-dark/60 mt-0.5">
            Pedidos de material y aprobaciones
          </p>
        </div>
        {firstProjectId && (
          <AppLink href={`/projects/${firstProjectId}/orders`}>
            <PrimaryButton>
              <Plus className="w-4 h-4" />
              Nuevo pedido
            </PrimaryButton>
          </AppLink>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <AppLink
          href={firstProjectId ? `/projects/${firstProjectId}/orders` : "/projects"}
        >
          <StatCard
            title="Pedidos pendientes"
            value={loading ? "—" : pedidosPendientes}
            icon={Package}
            className="hover:shadow-md transition-shadow cursor-pointer"
          />
        </AppLink>
        <AppLink
          href={firstProjectId ? `/projects/${firstProjectId}/orders` : "/projects"}
        >
          <StatCard
            title="Pedidos aprobados"
            value={loading ? "—" : pedidosAprobados}
            icon={Package}
            className="hover:shadow-md transition-shadow cursor-pointer"
          />
        </AppLink>
        <AppLink
          href={firstProjectId ? `/projects/${firstProjectId}/orders` : "/projects"}
        >
          <StatCard
            title="Pedidos por facturar"
            value={loading ? "—" : pedidosPorFacturar}
            icon={Package}
            className="hover:shadow-md transition-shadow cursor-pointer"
          />
        </AppLink>
      </div>

      {/* Últimos pedidos */}
      <div className="rounded-lg bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-tuvia-dark">
            Últimos pedidos
          </h2>
          {firstProjectId && (
            <AppLink
              href={`/projects/${firstProjectId}/orders`}
              className="text-sm font-medium text-tuvia-primary hover:underline inline-flex items-center gap-0.5"
            >
              Ver todos
              <ChevronRight className="w-4 h-4" />
            </AppLink>
          )}
        </div>
        {loading ? (
          <p className="text-tuvia-dark/60 text-sm py-8">Cargando…</p>
        ) : recentOrders.length === 0 ? (
          <p className="text-tuvia-dark/60 text-sm py-8">
            No hay pedidos. Crea uno con el botón &quot;Nuevo pedido&quot;.
          </p>
        ) : (
          <div className="space-y-3">
            {recentOrders.map((o) => {
              const needsAction = o.status !== "invoiced";
              return (
                <AppLink
                  key={o.id}
                  href={
                    o.project?.id
                      ? `/projects/${o.project.id}/orders`
                      : "/projects"
                  }
                  className={`block p-3 rounded-lg border transition-colors ${
                    needsAction
                      ? "border-amber-200 bg-amber-50/50 hover:bg-amber-50"
                      : "border-slate-100 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-tuvia-dark truncate">
                        {o.items?.[0]?.materialName ?? "Pedido"} — {o.project?.name ?? "—"}
                      </p>
                      <p className="text-xs text-tuvia-dark/60 mt-0.5">
                        {formatDate(o.createdAt)} · {statusLabel(o.status)}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-tuvia-dark/40 shrink-0" />
                  </div>
                </AppLink>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
