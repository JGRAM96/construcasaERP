"use client";

import { useEffect, useState, useRef } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import { Download, Trash2, AlertTriangle } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { CardContainer } from "@/components/ui/CardContainer";
import { isAccountAdminRole, usePermissions } from "@/hooks/useUserRole";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";
import { INTERNAL_MODE } from "@/lib/internalMode";

interface Organization {
  id: string;
  name: string;
  ownerId: string;
  planType: string;
  role: string;
  createdAt?: string;
  owner?: {
    name?: string | null;
    email: string;
  };
}

function canDeleteOrganization(org: Organization): boolean {
  return isAccountAdminRole(org.role);
}

function canExportOrganization(org: Organization): boolean {
  return isAccountAdminRole(org.role);
}

function parseDownloadFilename(contentDisposition: string | null): string | null {
  if (!contentDisposition) return null;
  const m = /filename\*?=(?:UTF-8''|")?([^";\n]+)/i.exec(contentDisposition);
  const raw = m?.[1]?.replace(/^"|"$/g, "").trim();
  return raw || null;
}

export default function ConfigPage() {
  const router = useAppRouter();
  const { permissions: p, isOwner } = usePermissions();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportingOrgId, setExportingOrgId] = useState<string | null>(null);
  const [deletingOrgId, setDeletingOrgId] = useState<string | null>(null);
  const [deleteConfirmOrg, setDeleteConfirmOrg] = useState<Organization | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const deletingRef = useRef(false);

  const handleExportOrganization = async (org: Organization) => {
    setExportingOrgId(org.id);
    setError(null);
    try {
      const res = await apiClient.raw(
        `/organizations/${org.id}/export`,
        { method: "GET" },
        getApiOptions(org.id)
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          (err as { message?: string }).message ?? `Error ${res.status}`
        );
      }
      const blob = await res.blob();
      const headerName = parseDownloadFilename(res.headers.get("Content-Disposition"));
      const filename =
        headerName ??
        `export-${org.name.replace(/\s+/g, "-").slice(0, 40)}-${new Date().toISOString().slice(0, 10)}-tuvia.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al exportar");
    } finally {
      setExportingOrgId(null);
    }
  };

  const handleDeleteOrganization = async (org: Organization) => {
    if (deleteConfirmText.trim() !== org.name.trim()) {
      setError("Escribe el nombre exacto de la empresa para confirmar.");
      return;
    }
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeletingOrgId(org.id);
    setError(null);
    try {
      await apiClient.delete(`/organizations/${org.id}`, getApiOptions(org.id));
      setDeleteConfirmOrg(null);
      setDeleteConfirmText("");
      await fetchOrganizations({ silent: true });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al eliminar la empresa");
    } finally {
      deletingRef.current = false;
      setDeletingOrgId(null);
    }
  };

  const fetchOrganizations = async (opts?: { silent?: boolean }) => {
    try {
      if (!opts?.silent) setLoading(true);
      const data = await apiClient.get<{ organizations: Organization[] }>("/organizations/me");
      setOrganizations(data.organizations ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar organizaciones");
      setOrganizations([]);
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrganizations();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = companyName.trim();
    if (!name) {
      setError("El nombre de la empresa es obligatorio");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await apiClient.post("/organizations", { name });
      setCompanyName("");
      await fetchOrganizations({ silent: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al crear la empresa");
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    return d.toLocaleDateString("es-ES", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const getOwnerDisplay = (org: Organization) => {
    if (isAccountAdminRole(org.role)) return "Tú";
    if (org.owner?.name) return org.owner.name;
    if (org.owner?.email) return org.owner.email;
    return "—";
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-slate-500 text-sm">Cargando configuración...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h2 className="text-lg font-semibold text-tuvia-dark mb-2">
          Configuración
        </h2>
        <p className="text-slate-500 text-sm mb-4">
          Administra tu empresa y preferencias.
        </p>
      </div>

      {organizations.length > 0 ? (
        <>
        {!INTERNAL_MODE && isOwner && p.organization.canEdit && (
          <CardContainer>
            <AppLink
              href="/config/billing"
              className="inline-flex items-center gap-2 text-tuvia-primary hover:underline font-medium"
            >
              Plan y facturación →
            </AppLink>
            <p className="text-sm text-tuvia-dark/60 mt-1">
              Consulta tu plan, período de prueba y actualiza a Pro o Enterprise con Stripe.
            </p>
          </CardContainer>
        )}
        {p.organization.canEdit && (
          <CardContainer>
            <AppLink
              href="/config/permissions"
              className="inline-flex items-center gap-2 text-tuvia-primary hover:underline font-medium"
            >
              Permisos por rol →
            </AppLink>
            <p className="text-sm text-tuvia-dark/60 mt-1">
              Configura qué puede hacer cada rol (administrativo, residente, compras).
            </p>
          </CardContainer>
        )}
        {p.organization.canEdit && (
          <CardContainer>
            <AppLink
              href="/config/users"
              className="inline-flex items-center gap-2 text-tuvia-primary hover:underline font-medium"
            >
              Equipo y accesos →
            </AppLink>
            <p className="text-sm text-tuvia-dark/60 mt-1">
              Invitar por correo, asignar roles, renovar o cancelar invitaciones y quitar
              miembros.
            </p>
          </CardContainer>
        )}
        {(p.contracts.canCreate || p.contracts.canEdit) && (
          <CardContainer>
            <AppLink
              href="/config/contracts"
              className="inline-flex items-center gap-2 text-tuvia-primary hover:underline font-medium"
            >
              Plantillas de contrato →
            </AppLink>
            <p className="text-sm text-tuvia-dark/60 mt-1">
              Sube y gestiona plantillas DOCX para contratos laborales.
            </p>
          </CardContainer>
        )}
        {(p.contracts.canCreate || p.contracts.canEdit) && (
          <CardContainer>
            <AppLink
              href="/config/receipts"
              className="inline-flex items-center gap-2 text-tuvia-primary hover:underline font-medium"
            >
              Plantillas de recibo →
            </AppLink>
            <p className="text-sm text-tuvia-dark/60 mt-1">
              Plantillas independientes para recibos y otros documentos (tipo{" "}
              <code className="text-xs bg-slate-100 px-1 rounded">receipt</code>
              ).
            </p>
          </CardContainer>
        )}
        <CardContainer>
          <h3 className="text-base font-semibold text-tuvia-dark mb-4">
            Tu empresa
          </h3>
          {organizations.map((org) => (
            <div
              key={org.id}
              className="border-b border-slate-100 last:border-0 pb-4 last:pb-0 mb-4 last:mb-0"
            >
              <p className="text-slate-700 font-medium">{org.name}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                <span>
                  <strong className="text-slate-600">Propietario:</strong>{" "}
                  {getOwnerDisplay(org)}
                </span>
                <span>
                  <strong className="text-slate-600">Creado:</strong>{" "}
                  {formatDate(org.createdAt)}
                </span>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {canExportOrganization(org) && (
                  <button
                    type="button"
                    disabled={exportingOrgId === org.id}
                    onClick={() => handleExportOrganization(org)}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    {exportingOrgId === org.id ? "Exportando…" : "Exportar empresa"}
                  </button>
                )}
                {canDeleteOrganization(org) && (
                  <button
                    type="button"
                    disabled={deletingOrgId === org.id}
                    onClick={() => {
                      setDeleteConfirmOrg(org);
                      setDeleteConfirmText("");
                      setError(null);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Eliminar empresa
                  </button>
                )}
              </div>
            </div>
          ))}
        </CardContainer>
        </>
      ) : (
        <CardContainer>
          <h3 className="text-base font-semibold text-tuvia-dark mb-4">
            Crea tu empresa
          </h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField
              label="Nombre de la empresa"
              required
              error={error ?? undefined}
            >
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Mi Empresa de Construcción"
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-tuvia-primary focus:outline-none focus:ring-1 focus:ring-tuvia-primary"
              />
            </FormField>
            <PrimaryButton type="submit" disabled={submitting}>
              {submitting ? "Creando..." : "Crear empresa"}
            </PrimaryButton>
          </form>
        </CardContainer>
      )}

      {deleteConfirmOrg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-org-title"
        >
          <div
            className="rounded-xl border border-slate-200 bg-white shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-red-100 bg-red-50/80">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-red-600 shrink-0" aria-hidden />
                <div>
                  <h2 id="delete-org-title" className="font-semibold text-tuvia-dark">
                    Eliminar empresa
                  </h2>
                  <p className="text-sm text-tuvia-dark/80 mt-2">
                    Se borrarán de forma permanente proyectos, trabajadores, nóminas, contratos,
                    movimientos financieros y archivos asociados. Esta acción no se puede deshacer.
                  </p>
                  <p className="text-sm font-medium text-tuvia-dark mt-3">
                    Escribe <strong>{deleteConfirmOrg.name}</strong> para confirmar:
                  </p>
                </div>
              </div>
            </div>
            <div className="px-6 py-4 space-y-3">
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={deleteConfirmOrg.name}
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-400 focus:outline-none focus:ring-1 focus:ring-red-400"
                autoComplete="off"
              />
              {error && (
                <p className="text-sm text-red-600">{error}</p>
              )}
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOrg(null);
                  setDeleteConfirmText("");
                  setError(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  deletingOrgId === deleteConfirmOrg.id ||
                  deleteConfirmText.trim() !== deleteConfirmOrg.name.trim()
                }
                onClick={() => handleDeleteOrganization(deleteConfirmOrg)}
                className="rounded-lg border border-red-600 bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deletingOrgId === deleteConfirmOrg.id ? "Eliminando…" : "Eliminar definitivamente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
