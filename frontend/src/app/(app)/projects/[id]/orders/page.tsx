"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { useParams } from "next/navigation";
import { AppLink } from "@/components/ui/AppLink";
import { ArrowLeft, Plus, X, Pencil, Eye, Trash2 } from "lucide-react";
import { apiClient, createIdempotencySlot } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";
import { OrderForm } from "@/components/orders/OrderForm";
import { PurchaseModal } from "@/components/PurchaseModal";
import { SupplierPaymentModal } from "@/components/SupplierPaymentModal";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";
import { OrderInvoiceModal } from "@/components/OrderInvoiceModal";

type OrderItem = {
  id: string;
  materialName: string;
  unit: string;
  quantity: number | string;
  note: string | null;
};

type Order = {
  id: string;
  notes: string | null;
  status: string;
  createdAt: string;
  projectId?: string;
  project?: { id: string; name: string };
  createdBy?: { id: string; name: string | null; email: string };
  items: OrderItem[];
  purchase?: {
    id: string;
    totalAmount: number | string;
    invoiceUrl: string | null;
    createdAt: string;
    supplierId?: string | null;
    supplier?: { id: string; name: string } | null;
  } | null;
  /** API supplier-payments / órdenes enriquecidas */
  totalPaid?: number;
  pendingAmount?: number | null;
  orderTotal?: number | null;
  orderInvoices?: Array<{
    id: string;
    supplierName: string;
    supplierId: string | null;
    totalAmount: number;
    invoiceFileUrl: string | null;
    createdAt: string;
  }>;
};

type SupplierPaymentRow = {
  id: string;
  amount: number;
  concept: string | null;
  paymentDate: string;
  receiptUrl: string | null;
};

function formatMxMoney(n: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 2,
  }).format(n);
}

/** Coherenta con backend: prioriza campos API; si falta pending, deriva de total − pagado */
function orderPaymentSummary(order: Order): {
  totalPaid: number;
  orderTotal: number | null;
  pendingAmount: number | null;
} {
  const totalPaid = Number(order.totalPaid ?? 0);
  const orderTotal =
    order.orderTotal != null
      ? Number(order.orderTotal)
      : order.purchase?.totalAmount != null
        ? Number(order.purchase.totalAmount)
        : null;
  const pendingAmount =
    order.pendingAmount != null
      ? Number(order.pendingAmount)
      : orderTotal != null
        ? Math.max(0, orderTotal - totalPaid)
        : null;
  return { totalPaid, orderTotal, pendingAmount };
}

type Supplier = { id: string; name: string };

/** Map current status -> next status. invoiced has no next. */
const NEXT_STATUS: Record<string, string> = {
  pending: "approved",
  approved: "purchased",
  purchased: "invoiced",
};

const STATUS_ACTION_LABELS: Record<string, string> = {
  pending: "Aprobar",
  approved: "Comprado",
  purchased: "Facturado",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  approved: "Aprobado",
  purchased: "Comprado",
  invoiced: "Facturado",
};

const STATUS_OPTIONS = [
  { value: "pending", label: "Pendiente" },
  { value: "approved", label: "Aprobado" },
  { value: "purchased", label: "Comprado" },
  { value: "invoiced", label: "Facturado" },
];

function formatDate(s: string): string {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleDateString("es-MX", { dateStyle: "medium" });
}

export default function ProjectOrdersPage() {
  const params = useParams();
  const id = params.id as string;
  const { organizationId } = useUserRole();
  const { permissions: p } = usePermissions();
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [purchaseModalOrderId, setPurchaseModalOrderId] = useState<string | null>(null);

  const [deleteOrderId, setDeleteOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);
  const [detailStatus, setDetailStatus] = useState("");
  const [detailNotes, setDetailNotes] = useState("");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [savingDetail, setSavingDetail] = useState(false);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPaymentRow[]>(
    []
  );
  const [supplierPaymentModalOpen, setSupplierPaymentModalOpen] =
    useState(false);
  const [supplierPaymentSubmitting, setSupplierPaymentSubmitting] =
    useState(false);
  const [invoiceModalOrderId, setInvoiceModalOrderId] = useState<string | null>(
    null
  );
  const [invoiceSubmitting, setInvoiceSubmitting] = useState(false);
  const [invoiceIdempotency] = useState(createIdempotencySlot);
  const [purchaseIdempotency] = useState(createIdempotencySlot);
  const [paymentIdempotency] = useState(createIdempotencySlot);
  const [createModalPortalReady, setCreateModalPortalReady] = useState(false);

  useEffect(() => {
    setCreateModalPortalReady(true);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [modalOpen]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<{ orders: Order[] }>(`/projects/${id}/orders`, opts);
      setOrders(data.orders ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar");
    } finally {
      setLoading(false);
    }
  }, [id, opts]);

  const loadSuppliers = useCallback(async () => {
    try {
      const data = await apiClient.get<{ suppliers?: Supplier[] }>("/suppliers", opts);
      setSuppliers(data.suppliers ?? []);
    } catch {
      setSuppliers([]);
    }
  }, [opts]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const loadSupplierPaymentsForOrder = useCallback(
    async (orderId: string) => {
      try {
        const o = getApiOptions(organizationId);
        const data = await apiClient.get<{ payments: SupplierPaymentRow[] }>(
          `/supplier-payments?purchaseOrderId=${encodeURIComponent(orderId)}`,
          o
        );
        setSupplierPayments(data.payments ?? []);
      } catch {
        setSupplierPayments([]);
      }
    },
    [organizationId]
  );

  const openDetailModal = async (orderId: string) => {
    setDetailOrderId(orderId);
    setDetailOrder(null);
    setSupplierPayments([]);
    setSupplierPaymentModalOpen(false);
    setError(null);
    try {
      const order = await apiClient.get<Order>(`/orders/${orderId}`, opts);
      setDetailOrder(order);
      setDetailStatus(order.status);
      setDetailNotes(order.notes ?? "");
      await loadSupplierPaymentsForOrder(orderId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar pedido");
      setDetailOrderId(null);
    }
  };

  const closeDetailModal = () => {
    setDetailOrderId(null);
    setDetailOrder(null);
    setSupplierPayments([]);
    setSupplierPaymentModalOpen(false);
    setInvoiceModalOrderId(null);
  };

  const handleDetailStatusChange = async () => {
    if (!detailOrderId || detailStatus === detailOrder?.status) return;
    setSavingDetail(true);
    setError(null);
    try {
      await apiClient.patch(
        `/orders/${detailOrderId}/status`,
        { status: detailStatus },
        opts
      );
      setDetailOrder((prev) => (prev ? { ...prev, status: detailStatus } : null));
      await loadOrders();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar estado");
    } finally {
      setSavingDetail(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteOrderId) return;
    setDeletingOrderId(deleteOrderId);
    setError(null);
    try {
      await apiClient.delete(`/orders/${deleteOrderId}`, opts);
      setDeleteOrderId(null);
      await loadOrders();
      if (detailOrderId === deleteOrderId) closeDetailModal();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar pedido");
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleStatusUpdate = async (orderId: string, nextStatus: string) => {
    if (nextStatus === "purchased") {
      setPurchaseModalOrderId(orderId);
      return;
    }
    if (nextStatus === "invoiced") {
      setInvoiceModalOrderId(orderId);
      return;
    }
    setUpdatingOrderId(orderId);
    setError(null);
    try {
      await apiClient.patch(`/orders/${orderId}/status`, { status: nextStatus }, opts);
      await loadOrders();
      if (detailOrderId === orderId) {
        setDetailOrder((prev) => (prev ? { ...prev, status: nextStatus } : null));
        setDetailStatus(nextStatus);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar estado");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleInvoiceConfirm = async (
    supplierId: string,
    totalAmount: number,
    invoiceBase64: string | null
  ) => {
    const oid = invoiceModalOrderId;
    if (!oid) return;
    setInvoiceSubmitting(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        supplierId,
        totalAmount,
      };
      if (invoiceBase64) {
        body.invoiceBase64 = invoiceBase64;
      }
      const result = await apiClient.post<Order>(
        `/orders/${oid}/invoice`,
        body,
        { ...opts, idempotency: invoiceIdempotency }
      );
      setInvoiceModalOrderId(null);
      await loadOrders();
      if (detailOrderId === oid) {
        setDetailOrder(result);
        setDetailStatus(result.status);
        await loadSupplierPaymentsForOrder(oid);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al registrar factura");
    } finally {
      setInvoiceSubmitting(false);
    }
  };

  const handlePurchaseConfirm = async (
    totalAmount: number,
    invoiceBase64: string | null,
    existingFileUrl?: string | null,
    supplierId: string | null = null
  ) => {
    if (!purchaseModalOrderId) return;
    setUpdatingOrderId(purchaseModalOrderId);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        status: "purchased",
        totalAmount,
        supplierId,
      };
      if (invoiceBase64) {
        payload.invoiceBase64 = invoiceBase64;
      } else if (existingFileUrl) {
        payload.invoiceUrl = existingFileUrl;
      }
      await apiClient.patch(`/orders/${purchaseModalOrderId}/status`, payload, {
        ...opts,
        idempotency: purchaseIdempotency,
      });
      setPurchaseModalOrderId(null);
      await loadOrders();
      if (detailOrderId === purchaseModalOrderId) {
        const fresh = await apiClient.get<Order>(`/orders/${purchaseModalOrderId}`, opts);
        setDetailOrder(fresh);
        setDetailStatus(fresh.status);
        await loadSupplierPaymentsForOrder(purchaseModalOrderId);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al registrar compra");
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSupplierPaymentConfirm = async (payload: {
    amount: number;
    concept: string | null;
    paymentDateIso: string;
    supplierId: string;
    receiptBase64: string | null;
    receiptContentType: string | null;
  }) => {
    if (!detailOrderId) return;
    setSupplierPaymentSubmitting(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        purchaseOrderId: detailOrderId,
        supplierId: payload.supplierId,
        amount: payload.amount,
        concept: payload.concept,
        paymentDate: payload.paymentDateIso,
      };
      if (payload.receiptBase64) {
        body.receiptBase64 = payload.receiptBase64;
        if (payload.receiptContentType) {
          body.receiptContentType = payload.receiptContentType;
        }
      }
      await apiClient.post("/supplier-payments", body, {
        ...opts,
        idempotency: paymentIdempotency,
      });
      setSupplierPaymentModalOpen(false);
      const fresh = await apiClient.get<Order>(`/orders/${detailOrderId}`, opts);
      setDetailOrder(fresh);
      await loadSupplierPaymentsForOrder(detailOrderId);
      await loadOrders();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Error al registrar pago a proveedor"
      );
    } finally {
      setSupplierPaymentSubmitting(false);
    }
  };

  const openCreateDesktopModal = () => {
    setError(null);
    setModalOpen(true);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <AppLink
          href={`/projects/${id}`}
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al proyecto
        </AppLink>
      </div>

      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-tuvia-dark">Pedidos de material</h1>
        {p.orders.canCreate && (
          <PrimaryButton
            type="button"
            onClick={() => openCreateDesktopModal()}
          >
            <Plus className="w-4 h-4" />
            Nuevo pedido
          </PrimaryButton>
        )}
      </div>

      {error && !modalOpen && !detailOrderId && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <CardContainer>
        {loading ? (
          <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
        ) : orders.length === 0 ? (
          <p className="text-tuvia-dark/60 py-8 text-center">
            No hay pedidos. Crea uno con el botón &quot;Nuevo pedido&quot;.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 font-medium text-tuvia-dark">
                    Materiales
                  </th>
                  <th className="text-left py-3 px-4 font-medium text-tuvia-dark">
                    Estado
                  </th>
                  <th className="text-left py-3 px-4 font-medium text-tuvia-dark">
                    Notas
                  </th>
                  <th className="text-left py-3 px-4 font-medium text-tuvia-dark w-24">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                    <td className="py-3 px-4">
                      <div className="space-y-1">
                        {o.items.map((item) => (
                          <div key={item.id} className="text-tuvia-dark">
                            {item.materialName} — {item.quantity} {item.unit}
                            {item.note && (
                              <span className="text-tuvia-dark/60 ml-1">
                                ({item.note})
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-tuvia-dark">
                          {STATUS_LABELS[o.status] ?? o.status}
                        </span>
                        {p.orders.canApprove && NEXT_STATUS[o.status] && (
                          <button
                            type="button"
                            onClick={() =>
                              handleStatusUpdate(o.id, NEXT_STATUS[o.status])
                            }
                            disabled={updatingOrderId === o.id}
                            className="px-2.5 py-1 rounded-md text-xs font-medium bg-tuvia-primary text-white hover:bg-tuvia-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {updatingOrderId === o.id
                              ? "Actualizando…"
                              : STATUS_ACTION_LABELS[o.status]}
                          </button>
                        )}
                        {p.orders.canApprove && o.status === "purchased" && (
                          <button
                            type="button"
                            onClick={() => setPurchaseModalOrderId(o.id)}
                            className="text-slate-500 hover:text-slate-700 p-1"
                            title="Editar compra"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {p.orders.canApprove &&
                          o.status === "invoiced" &&
                          o.purchase && (
                            <button
                              type="button"
                              onClick={() => setInvoiceModalOrderId(o.id)}
                              className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-200 text-tuvia-dark hover:bg-slate-50"
                            >
                              Agregar factura
                            </button>
                          )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-tuvia-dark/70">
                      {o.notes ?? "—"}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetailModal(o.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Ver
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteOrderId(o.id)}
                          disabled={
                            o.status === "approved" ||
                            o.status === "purchased" ||
                            o.status === "invoiced"
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={
                            o.status === "approved" ||
                            o.status === "purchased" ||
                            o.status === "invoiced"
                              ? "No se puede eliminar un pedido aprobado, comprado o facturado"
                              : "Eliminar pedido"
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContainer>

      {/* Create order modal: portal a document.body + capas fijas (evita stacking/overflow del layout) */}
      {modalOpen &&
        createModalPortalReady &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 pt-[env(safe-area-inset-top,0px)] md:p-4"
            onClick={() => setModalOpen(false)}
            role="presentation"
          >
            <div
              className="relative z-[10000] flex min-h-[100dvh] w-full flex-col rounded-none bg-white p-4 shadow-lg md:h-auto md:min-h-0 md:max-h-[min(90vh,100vh)] md:max-w-2xl md:overflow-hidden md:rounded-lg"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-order-modal-title"
            >
              <div className="mb-4 flex shrink-0 items-center justify-between md:mb-6">
                <h2
                  id="create-order-modal-title"
                  className="text-lg font-semibold text-tuvia-dark"
                >
                  Nuevo pedido de material
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg p-2 text-tuvia-dark/60 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <OrderForm
                projectId={id}
                variant="desktop"
                onSuccess={async () => {
                  setModalOpen(false);
                  await loadOrders();
                }}
                onCancel={() => setModalOpen(false)}
              />
            </div>
          </div>,
          document.body
        )}

      {/* Order detail drawer */}
      {detailOrderId && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/50"
            onClick={closeDetailModal}
            aria-hidden="true"
          />
          <div className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg bg-white shadow-xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-tuvia-dark">Detalle del pedido</h2>
              <button
                type="button"
                onClick={closeDetailModal}
                className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              {error && detailOrderId && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
                </div>
              )}
              {!detailOrder ? (
                <p className="text-tuvia-dark/60">Cargando…</p>
              ) : (
                <>
                  <div className="space-y-3">
                    <div>
                      <span className="text-xs font-medium text-tuvia-dark/60 uppercase">Obra</span>
                      <p className="text-tuvia-dark">{detailOrder.project?.name ?? "—"}</p>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-tuvia-dark/60 uppercase">Creado por</span>
                      <p className="text-tuvia-dark">
                        {detailOrder.createdBy?.name ?? detailOrder.createdBy?.email ?? "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-tuvia-dark/60 uppercase">Fecha</span>
                      <p className="text-tuvia-dark">{formatDate(detailOrder.createdAt)}</p>
                    </div>
                    <FormField label="Estado">
                      <div className="flex items-center gap-2">
                        <select
                          value={detailStatus}
                          onChange={(e) => setDetailStatus(e.target.value)}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-sm flex-1"
                          disabled={!p.orders.canApprove}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        {p.orders.canApprove && detailStatus !== detailOrder.status && (
                          <PrimaryButton
                            onClick={handleDetailStatusChange}
                            disabled={savingDetail}
                          >
                            {savingDetail ? "Guardando…" : "Guardar"}
                          </PrimaryButton>
                        )}
                      </div>
                    </FormField>
                    <FormField label="Notas">
                      <textarea
                        value={detailNotes}
                        onChange={(e) => setDetailNotes(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm min-h-[60px]"
                        placeholder="Notas del pedido"
                        readOnly
                      />
                    </FormField>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-tuvia-dark mb-3">Materiales</h3>
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200">
                            <th className="text-left py-2 px-3 font-medium text-tuvia-dark">Material</th>
                            <th className="text-left py-2 px-3 font-medium text-tuvia-dark w-20">Cantidad</th>
                            <th className="text-left py-2 px-3 font-medium text-tuvia-dark w-20">Unidad</th>
                            <th className="text-left py-2 px-3 font-medium text-tuvia-dark">Nota</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detailOrder.items.map((item) => (
                            <tr key={item.id} className="border-b border-slate-100 last:border-0">
                              <td className="py-2 px-3 text-tuvia-dark">{item.materialName}</td>
                              <td className="py-2 px-3 text-tuvia-dark">{item.quantity}</td>
                              <td className="py-2 px-3 text-tuvia-dark">{item.unit}</td>
                              <td className="py-2 px-3 text-tuvia-dark/70">{item.note ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-tuvia-dark mb-3">Compra registrada</h3>
                    <div className="space-y-2 border border-slate-200 rounded-lg p-4 text-sm">
                      {detailOrder.purchase ? (
                        <>
                          <p>
                            <span className="text-tuvia-dark/60">Proveedor: </span>
                            <span className="text-tuvia-dark">
                              {detailOrder.purchase.supplier?.name ?? "— (editar compra para asignar)"}
                            </span>
                          </p>
                          <p>
                            <span className="text-tuvia-dark/60">Monto: </span>
                            <span className="text-tuvia-dark font-medium tabular-nums">
                              {detailOrder.purchase.totalAmount != null
                                ? new Intl.NumberFormat("es-MX", {
                                    style: "currency",
                                    currency: "MXN",
                                    maximumFractionDigits: 2,
                                  }).format(Number(detailOrder.purchase.totalAmount))
                                : "—"}
                            </span>
                          </p>
                          <p>
                            <span className="text-tuvia-dark/60">Fecha de compra: </span>
                            <span className="text-tuvia-dark">
                              {formatDate(detailOrder.purchase.createdAt)}
                            </span>
                          </p>
                          {detailOrder.purchase.invoiceUrl && (
                            <SecureStoragePdfLink
                              href={detailOrder.purchase.invoiceUrl}
                              organizationId={organizationId}
                              className="inline-block text-tuvia-primary font-medium hover:underline"
                            >
                              Ver factura (PDF)
                            </SecureStoragePdfLink>
                          )}
                        </>
                      ) : (
                        <p className="text-tuvia-dark/60">
                          Aún no hay compra registrada. Avanza el estado del pedido hasta
                          &quot;Comprado&quot;.
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="text-sm font-semibold text-tuvia-dark">
                        Facturas del pedido
                      </h3>
                      {p.orders.canApprove &&
                        detailOrder.purchase &&
                        (detailOrder.status === "purchased" ||
                          detailOrder.status === "invoiced") && (
                          <button
                            type="button"
                            onClick={() => setInvoiceModalOrderId(detailOrder.id)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-tuvia-dark border border-slate-200 hover:bg-slate-200"
                          >
                            Agregar factura
                          </button>
                        )}
                    </div>
                    {(detailOrder.orderInvoices?.length ?? 0) === 0 ? (
                      <p className="text-sm text-tuvia-dark/60 border border-dashed border-slate-200 rounded-lg px-4 py-4">
                        No hay facturas registradas en el sistema para este pedido.
                        {(detailOrder.status === "purchased" ||
                          detailOrder.status === "invoiced") &&
                          detailOrder.purchase &&
                          " Usa «Agregar factura» o el botón «Facturado» en la lista."}
                      </p>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200">
                              <th className="text-left py-2 px-3 font-medium text-tuvia-dark">
                                Proveedor
                              </th>
                              <th className="text-right py-2 px-3 font-medium text-tuvia-dark">
                                Monto
                              </th>
                              <th className="text-left py-2 px-3 font-medium text-tuvia-dark">
                                Fecha
                              </th>
                              <th className="text-left py-2 px-3 font-medium text-tuvia-dark w-20">
                                PDF
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {detailOrder.orderInvoices!.map((inv) => (
                              <tr
                                key={inv.id}
                                className="border-b border-slate-100 last:border-0"
                              >
                                <td className="py-2 px-3 text-tuvia-dark">
                                  {inv.supplierName}
                                </td>
                                <td className="py-2 px-3 text-right font-medium tabular-nums">
                                  {formatMxMoney(inv.totalAmount)}
                                </td>
                                <td className="py-2 px-3 text-tuvia-dark/80 whitespace-nowrap">
                                  {formatDate(inv.createdAt)}
                                </td>
                                <td className="py-2 px-3">
                                  {inv.invoiceFileUrl ? (
                                    <SecureStoragePdfLink
                                      href={inv.invoiceFileUrl}
                                      organizationId={organizationId}
                                      className="text-tuvia-primary text-xs font-medium hover:underline"
                                    >
                                      Ver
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
                    )}
                  </div>

                  {detailOrder.purchase && (() => {
                    const pay = orderPaymentSummary(detailOrder);
                    return (
                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-2 text-center text-xs sm:text-sm">
                          <div className="rounded-lg border border-slate-200 bg-white p-3">
                            <div className="text-tuvia-dark/60 font-medium uppercase tracking-wide">
                              Total pedido
                            </div>
                            <div className="mt-1 font-semibold tabular-nums text-tuvia-dark">
                              {pay.orderTotal != null
                                ? formatMxMoney(pay.orderTotal)
                                : "—"}
                            </div>
                          </div>
                          <div className="rounded-lg border border-slate-200 bg-white p-3">
                            <div className="text-tuvia-dark/60 font-medium uppercase tracking-wide">
                              Pagado
                            </div>
                            <div className="mt-1 font-semibold tabular-nums text-emerald-700">
                              {formatMxMoney(pay.totalPaid)}
                            </div>
                          </div>
                          <div
                            className={`rounded-lg border p-3 ${
                              pay.pendingAmount != null && pay.pendingAmount <= 0
                                ? "border-emerald-200 bg-emerald-50/60"
                                : "border-amber-200 bg-amber-50/40"
                            }`}
                          >
                            <div className="text-tuvia-dark/60 font-medium uppercase tracking-wide">
                              Pendiente
                            </div>
                            <div
                              className={`mt-1 font-semibold tabular-nums ${
                                pay.pendingAmount != null && pay.pendingAmount <= 0
                                  ? "text-emerald-800"
                                  : "text-amber-900"
                              }`}
                            >
                              {pay.pendingAmount != null
                                ? formatMxMoney(pay.pendingAmount)
                                : "—"}
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <h3 className="text-sm font-semibold text-tuvia-dark">
                              Pagos realizados
                            </h3>
                            {p.orders.canApprove && (
                              <button
                                type="button"
                                onClick={() => setSupplierPaymentModalOpen(true)}
                                disabled={
                                  pay.pendingAmount == null ||
                                  pay.pendingAmount <= 0
                                }
                                title={
                                  pay.pendingAmount == null
                                    ? "No hay total de pedido definido para pagar"
                                    : pay.pendingAmount <= 0
                                      ? "No hay saldo pendiente"
                                      : undefined
                                }
                                className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-tuvia-primary text-white hover:bg-tuvia-primary/90 disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                Registrar pago
                              </button>
                            )}
                          </div>
                          {pay.pendingAmount != null && pay.pendingAmount <= 0 && (
                            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mb-3">
                              Pedido liquidado: el total ya está cubierto por los pagos
                              registrados.
                            </p>
                          )}
                          {supplierPayments.length === 0 ? (
                            <p className="text-sm text-tuvia-dark/60 border border-dashed border-slate-200 rounded-lg px-4 py-6 text-center">
                              No hay pagos registrados aún.
                            </p>
                          ) : (
                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                              <table className="w-full text-sm">
                                <thead>
                                  <tr className="bg-slate-50 border-b border-slate-200">
                                    <th className="text-left py-2 px-3 font-medium text-tuvia-dark">
                                      Fecha
                                    </th>
                                    <th className="text-right py-2 px-3 font-medium text-tuvia-dark">
                                      Monto
                                    </th>
                                    <th className="text-left py-2 px-3 font-medium text-tuvia-dark">
                                      Concepto
                                    </th>
                                    <th className="text-left py-2 px-3 font-medium text-tuvia-dark w-24">
                                      Doc.
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {supplierPayments.map((sp) => (
                                    <tr
                                      key={sp.id}
                                      className="border-b border-slate-100 last:border-0"
                                    >
                                      <td className="py-2 px-3 text-tuvia-dark whitespace-nowrap">
                                        {formatDate(sp.paymentDate)}
                                      </td>
                                      <td className="py-2 px-3 text-right font-medium tabular-nums text-tuvia-dark">
                                        {formatMxMoney(sp.amount)}
                                      </td>
                                      <td className="py-2 px-3 text-tuvia-dark/80">
                                        {sp.concept?.trim() ? sp.concept : "—"}
                                      </td>
                                      <td className="py-2 px-3">
                                        {sp.receiptUrl ? (
                                          <SecureStoragePdfLink
                                            href={sp.receiptUrl}
                                            organizationId={organizationId}
                                            className="text-tuvia-primary text-xs font-medium hover:underline"
                                          >
                                            Ver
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
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {p.orders.canApprove && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {NEXT_STATUS[detailOrder.status] && (
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusUpdate(detailOrder.id, NEXT_STATUS[detailOrder.status])
                          }
                          disabled={updatingOrderId === detailOrder.id}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium bg-tuvia-primary text-white hover:bg-tuvia-primary/90 disabled:opacity-50"
                        >
                          {updatingOrderId === detailOrder.id
                            ? "Actualizando…"
                            : STATUS_ACTION_LABELS[detailOrder.status]}
                        </button>
                      )}
                      {detailOrder.status === "purchased" && (
                        <button
                          type="button"
                          onClick={() => setPurchaseModalOrderId(detailOrder.id)}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium border border-slate-200 hover:bg-slate-50"
                        >
                          <Pencil className="w-4 h-4 inline mr-1" />
                          Editar compra
                        </button>
                      )}
                      {detailOrder.status === "invoiced" && detailOrder.purchase && (
                        <button
                          type="button"
                          onClick={() => setInvoiceModalOrderId(detailOrder.id)}
                          className="px-3 py-1.5 rounded-lg text-sm font-medium border border-slate-200 hover:bg-slate-50"
                        >
                          Agregar factura
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* Delete confirmation modal */}
      {deleteOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <h2 className="text-lg font-semibold text-tuvia-dark mb-2">
              ¿Eliminar pedido?
            </h2>
            <p className="text-tuvia-dark/70 text-sm mb-6">
              Esta acción no se puede deshacer. El pedido se eliminará permanentemente.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setDeleteOrderId(null)}
                className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deletingOrderId !== null}
                className="px-4 py-2.5 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deletingOrderId ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {invoiceModalOrderId && (
        <OrderInvoiceModal
          orderId={invoiceModalOrderId}
          isFirstInvoice={
            (
              orders.find((o) => o.id === invoiceModalOrderId) ?? detailOrder
            )?.status === "purchased"
          }
          suppliers={suppliers}
          onConfirm={handleInvoiceConfirm}
          onCancel={() => {
            setError(null);
            setInvoiceModalOrderId(null);
          }}
          submitting={invoiceSubmitting}
          error={error}
        />
      )}

      {purchaseModalOrderId && (() => {
        const order = orders.find((o) => o.id === purchaseModalOrderId) ?? detailOrder;
        const amount = order?.purchase?.totalAmount;
        const invoiceUrl = order?.purchase?.invoiceUrl;
        return (
          <PurchaseModal
            orderId={purchaseModalOrderId}
            organizationId={organizationId}
            initialAmount={amount != null ? Number(amount) : undefined}
            initialInvoiceUrl={invoiceUrl ?? undefined}
            suppliers={suppliers}
            initialSupplierId={order?.purchase?.supplierId ?? ""}
            onConfirm={handlePurchaseConfirm}
            onCancel={() => {
              setError(null);
              setPurchaseModalOrderId(null);
            }}
            submitting={updatingOrderId === purchaseModalOrderId}
            error={error}
          />
        );
      })()}

      {supplierPaymentModalOpen &&
        detailOrderId &&
        detailOrder &&
        detailOrder.purchase &&
        (() => {
          const sm = orderPaymentSummary(detailOrder);
          return (
            <SupplierPaymentModal
              purchaseOrderId={detailOrderId}
              purchaseSupplierId={detailOrder.purchase.supplierId ?? null}
              suppliers={suppliers}
              pendingAmount={sm.pendingAmount}
              orderTotal={sm.orderTotal}
              totalPaid={sm.totalPaid}
              onConfirm={handleSupplierPaymentConfirm}
              onCancel={() => {
                setError(null);
                setSupplierPaymentModalOpen(false);
              }}
              submitting={supplierPaymentSubmitting}
              error={error}
            />
          );
        })()}
    </div>
  );
}
