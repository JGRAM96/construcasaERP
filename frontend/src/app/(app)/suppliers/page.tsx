"use client";

import { Fragment, useEffect, useState, useCallback, useMemo } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";
import { Plus, Pencil, Trash2, X, ChevronDown, ChevronRight } from "lucide-react";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";

type OverviewInvoice = {
  orderId: string;
  purchaseId: string;
  date: string;
  amount: number;
  invoiceUrl: string | null;
};

type OverviewProject = {
  projectId: string;
  projectName: string;
  invoices: OverviewInvoice[];
};

type OverviewSupplierRow = {
  id: string;
  name: string;
  relatedOrderCount: number;
  byProject: OverviewProject[];
};

function formatOverviewDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("es-MX", { dateStyle: "medium" });
}

function formatOverviewMoney(n: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 2,
  }).format(n);
}

type Supplier = {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
};

const emptyForm = () => ({
  name: "",
  contactName: "",
  phone: "",
  email: "",
  address: "",
  notes: "",
});

export default function SuppliersPage() {
  const { permissions: p } = usePermissions();
  const { organizationId } = useUserRole();
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const canOrdersView = p.orders.canView;
  const canManageSuppliers = p.orders.canApprove;

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [overviewRows, setOverviewRows] = useState<OverviewSupplierRow[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [expandedOverview, setExpandedOverview] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [formData, setFormData] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const loadSuppliers = useCallback(async () => {
    if (!organizationId) {
      setSuppliers([]);
      setLoading(false);
      return;
    }
    const o = getApiOptions(organizationId);
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<{ suppliers?: Supplier[] }>("/suppliers", o);
      setSuppliers(data.suppliers ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar");
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  const loadOverview = useCallback(async () => {
    if (!organizationId || !canOrdersView) {
      setOverviewRows([]);
      return;
    }
    const o = getApiOptions(organizationId);
    setOverviewLoading(true);
    try {
      const data = await apiClient.get<{ suppliers: OverviewSupplierRow[] }>(
        "/suppliers/overview",
        o
      );
      setOverviewRows(data.suppliers ?? []);
    } catch {
      setOverviewRows([]);
    } finally {
      setOverviewLoading(false);
    }
  }, [organizationId, canOrdersView]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const toggleOverviewRow = (id: string) => {
    setExpandedOverview((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openCreateModal = () => {
    setEditingSupplier(null);
    setFormData(emptyForm());
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (s: Supplier) => {
    setEditingSupplier(s);
    setFormData({
      name: s.name,
      contactName: s.contactName ?? "",
      phone: s.phone ?? "",
      email: s.email ?? "",
      address: s.address ?? "",
      notes: s.notes ?? "",
    });
    setError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingSupplier(null);
    setFormData(emptyForm());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = formData.name.trim();
    if (!name) {
      setError("El nombre es obligatorio");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (editingSupplier) {
        await apiClient.patch(
          `/suppliers/${editingSupplier.id}`,
          {
            name,
            contactName: formData.contactName.trim() || null,
            phone: formData.phone.trim() || null,
            email: formData.email.trim() || null,
            address: formData.address.trim() || null,
            notes: formData.notes.trim() || null,
          },
          opts
        );
      } else {
        await apiClient.post(
          "/suppliers",
          {
            name,
            contactName: formData.contactName.trim() || undefined,
            phone: formData.phone.trim() || undefined,
            email: formData.email.trim() || undefined,
            address: formData.address.trim() || undefined,
            notes: formData.notes.trim() || undefined,
          },
          opts
        );
      }
      closeModal();
      await loadSuppliers();
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (s: Supplier) => {
    if (!confirm(`¿Eliminar a ${s.name}?`)) return;
    setError(null);
    try {
      await apiClient.delete(`/suppliers/${s.id}`, opts);
      await loadSuppliers();
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar");
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-tuvia-dark">Proveedores</h1>
        {canManageSuppliers && (
        <PrimaryButton onClick={openCreateModal}>
          <Plus className="w-4 h-4" />
          Nuevo proveedor
        </PrimaryButton>
        )}
      </div>

      {error && !modalOpen && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {canOrdersView && (
        <CardContainer>
          <h2 className="text-base font-semibold text-tuvia-dark mb-1">
            Compras y facturas por proveedor
          </h2>
          <p className="text-sm text-tuvia-dark/60 mb-4">
            Pedidos donde asignaste el proveedor al registrar la compra. Pulsa una fila para ver
            facturas por obra.
          </p>
          {overviewLoading ? (
            <p className="text-tuvia-dark/60 text-sm py-6">Cargando…</p>
          ) : overviewRows.length === 0 ? (
            <p className="text-tuvia-dark/60 text-sm py-4">
              No hay compras vinculadas a proveedores. Al marcar un pedido como comprado, elige
              proveedor en el formulario.
            </p>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-tuvia-dark/70">
                    <th className="w-10 py-2 px-2" aria-hidden />
                    <th className="py-2 px-3 font-medium">Proveedor</th>
                    <th className="py-2 px-3 font-medium text-right">Pedidos con compra</th>
                  </tr>
                </thead>
                <tbody>
                  {overviewRows.map((row) => {
                    const open = expandedOverview.has(row.id);
                    return (
                      <Fragment key={row.id}>
                        <tr className="border-b border-slate-100 hover:bg-slate-50/80">
                          <td className="py-2 px-2">
                            <button
                              type="button"
                              onClick={() => toggleOverviewRow(row.id)}
                              className="p-1 rounded text-tuvia-dark/60 hover:bg-slate-100"
                              aria-expanded={open}
                              aria-label={open ? "Ocultar detalle" : "Ver facturas"}
                            >
                              {open ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="py-2 px-3 font-medium text-tuvia-dark">{row.name}</td>
                          <td className="py-2 px-3 text-right tabular-nums text-tuvia-dark/80">
                            {row.relatedOrderCount}
                          </td>
                        </tr>
                        {open && (
                          <tr className="border-b border-slate-100 bg-slate-50/50">
                            <td colSpan={3} className="py-3 px-4">
                              {row.byProject.length === 0 ? (
                                <p className="text-xs text-tuvia-dark/50">Sin facturas.</p>
                              ) : (
                                <div className="space-y-4">
                                  {row.byProject.map((proj) => (
                                    <div key={proj.projectId}>
                                      <p className="text-xs font-semibold text-tuvia-dark/70 mb-2">
                                        <AppLink
                                          href={`/projects/${proj.projectId}/orders`}
                                          className="text-tuvia-primary hover:underline"
                                        >
                                          {proj.projectName}
                                        </AppLink>
                                      </p>
                                      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
                                        <table className="w-full text-xs">
                                          <thead>
                                            <tr className="text-left text-tuvia-dark/60 border-b border-slate-100">
                                              <th className="py-1.5 px-2 font-medium">Fecha</th>
                                              <th className="py-1.5 px-2 font-medium text-right">
                                                Monto
                                              </th>
                                              <th className="py-1.5 px-2 font-medium">PDF</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {proj.invoices.map((inv) => (
                                              <tr
                                                key={inv.purchaseId}
                                                className="border-b border-slate-50 last:border-0"
                                              >
                                                <td className="py-1.5 px-2 whitespace-nowrap">
                                                  {formatOverviewDate(inv.date)}
                                                </td>
                                                <td className="py-1.5 px-2 text-right tabular-nums font-medium">
                                                  {formatOverviewMoney(inv.amount)}
                                                </td>
                                                <td className="py-1.5 px-2">
                                                  {inv.invoiceUrl ? (
                                                    <SecureStoragePdfLink
                                                      href={inv.invoiceUrl}
                                                      organizationId={organizationId}
                                                      className="text-tuvia-primary hover:underline"
                                                    >
                                                      Abrir
                                                    </SecureStoragePdfLink>
                                                  ) : (
                                                    <span className="text-tuvia-dark/40">—</span>
                                                  )}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContainer>
      )}

      <h2 className="text-base font-semibold text-tuvia-dark">Directorio de proveedores</h2>

      <CardContainer>
        {loading ? (
          <p className="text-tuvia-dark/60">Cargando…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-tuvia-dark/70">
                  <th className="pb-3 pr-4 font-medium">Nombre</th>
                  <th className="pb-3 pr-4 font-medium">Contacto</th>
                  <th className="pb-3 pr-4 font-medium">Teléfono</th>
                  <th className="pb-3 pr-4 font-medium">Email</th>
                  <th className="pb-3 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-tuvia-dark/50">
                      No hay proveedores. Crea uno con el botón &quot;Nuevo proveedor&quot;.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s) => (
                    <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                      <td className="py-3 pr-4 text-tuvia-dark font-medium">{s.name}</td>
                      <td className="py-3 pr-4 text-tuvia-dark/80">{s.contactName ?? "—"}</td>
                      <td className="py-3 pr-4 text-tuvia-dark/80">{s.phone ?? "—"}</td>
                      <td className="py-3 pr-4 text-tuvia-dark/80">{s.email ?? "—"}</td>
                      <td className="py-3">
                        {canManageSuppliers && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                            title="Editar"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(s)}
                            className="p-1.5 rounded hover:bg-red-50 text-red-600"
                            title="Eliminar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </CardContainer>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-tuvia-dark">
                {editingSupplier ? "Editar proveedor" : "Nuevo proveedor"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && modalOpen && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}
              <FormField label="Nombre" required>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Nombre del proveedor"
                  required
                />
              </FormField>
              <FormField label="Contacto">
                <input
                  type="text"
                  value={formData.contactName}
                  onChange={(e) => setFormData((p) => ({ ...p, contactName: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Persona de contacto"
                />
              </FormField>
              <FormField label="Teléfono">
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Teléfono"
                />
              </FormField>
              <FormField label="Email">
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="correo@ejemplo.com"
                />
              </FormField>
              <FormField label="Dirección">
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData((p) => ({ ...p, address: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Dirección"
                />
              </FormField>
              <FormField label="Notas">
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[60px]"
                  placeholder="Notas adicionales"
                />
              </FormField>
              <div className="flex gap-3 pt-2">
                <PrimaryButton type="submit" disabled={submitting}>
                  {submitting ? "Guardando…" : editingSupplier ? "Guardar" : "Crear"}
                </PrimaryButton>
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
