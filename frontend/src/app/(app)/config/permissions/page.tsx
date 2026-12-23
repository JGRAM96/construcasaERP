"use client";

import { useEffect, useState } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { CardContainer } from "@/components/ui/CardContainer";
import { usePermissions } from "@/hooks/useUserRole";

type RolePermission = {
  id: string;
  role: string;
  resource: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
};

const RESOURCE_LABELS: Record<string, string> = {
  workers: "Trabajadores",
  payroll: "Nómina",
  attendance: "Asistencia",
  orders: "Pedidos",
  projects: "Proyectos",
  subcontracts: "Subcontratos",
  estimations: "Estimaciones",
  reports: "Reportes",
  contracts: "Contratos",
  organization: "Organización",
  financial: "Finanzas / ingresos",
  materials: "Catálogo de materiales",
  worker_documents: "Datos y documentos del personal (INE, CURP, sueldo)",
};

const ROLE_ORDER = ["admin", "residente", "compras"] as const;
const ROLE_LABELS: Record<string, string> = {
  admin: "Administrativo",
  residente: "Residente",
  compras: "Compras",
};

const PERM_COLUMNS: Array<{
  key: keyof Pick<RolePermission, "canView" | "canCreate" | "canEdit" | "canDelete" | "canApprove">;
  label: string;
}> = [
  { key: "canView", label: "Ver" },
  { key: "canCreate", label: "Crear" },
  { key: "canEdit", label: "Editar" },
  { key: "canDelete", label: "Eliminar" },
  { key: "canApprove", label: "Aprobar" },
];

export default function PermissionsPage() {
  const { permissions: p, organizationId, loading: roleLoading } = usePermissions();
  const [permissions, setPermissions] = useState<RolePermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);

  const canEdit = p.organization.canEdit;

  const fetchPermissions = async () => {
    setLoading(true);
    setError(null);
    try {
      const opts = getApiOptions(organizationId);
      const data = await apiClient.get<{ permissions: RolePermission[] }>("/permissions", opts);
      setPermissions(data.permissions ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al cargar permisos");
      setPermissions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!roleLoading) fetchPermissions();
  }, [roleLoading, organizationId]);

  const handleToggle = async (
    perm: RolePermission,
    field: keyof Pick<RolePermission, "canView" | "canCreate" | "canEdit" | "canDelete" | "canApprove">
  ) => {
    if (!canEdit) return;
    setUpdating(perm.id);
    try {
      const opts = getApiOptions(organizationId);
      const updated = await apiClient.patch<RolePermission>(
        `/permissions/${perm.id}`,
        { [field]: !perm[field] },
        opts
      );
      setPermissions((prev) => prev.map((p) => (p.id === perm.id ? updated : p)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al actualizar");
    } finally {
      setUpdating(null);
    }
  };

  const permsByRole = ROLE_ORDER.reduce(
    (acc, r) => {
      acc[r] = permissions.filter((p) => p.role === r);
      return acc;
    },
    {} as Record<string, RolePermission[]>
  );

  if (!roleLoading && !p.organization.canEdit) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <AppLink
          href="/config"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a configuración
        </AppLink>
        <CardContainer>
          <p className="text-tuvia-dark/60 text-center py-8">
            Solo los administradores pueden ver y editar los permisos.
          </p>
        </CardContainer>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <AppLink
        href="/config"
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a configuración
      </AppLink>

      <h1 className="text-xl font-semibold text-tuvia-dark">
        Permisos por rol
      </h1>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <CardContainer>
        {loading ? (
          <p className="text-tuvia-dark/60 py-8 text-center">Cargando permisos…</p>
        ) : (
          <div className="space-y-8">
            {ROLE_ORDER.map((r) => (
              <section key={r}>
                <h2 className="text-base font-medium text-tuvia-dark mb-3">
                  {ROLE_LABELS[r]}
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-left">
                        <th className="py-3 px-4 font-medium text-tuvia-dark">
                          Recurso
                        </th>
                        {PERM_COLUMNS.map(({ label }) => (
                          <th
                            key={label}
                            className="py-3 px-4 font-medium text-tuvia-dark text-center"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(permsByRole[r] ?? []).length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-8 text-center text-tuvia-dark/60"
                          >
                            No hay permisos configurados para este rol.
                          </td>
                        </tr>
                      ) : (
                        (permsByRole[r] ?? []).map((perm) => (
                          <tr
                            key={perm.id}
                            className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50"
                          >
                            <td className="py-3 px-4 font-medium text-tuvia-dark">
                              {RESOURCE_LABELS[perm.resource] ?? perm.resource}
                            </td>
                            {PERM_COLUMNS.map(({ key }) => (
                              <td key={key} className="py-3 px-4 text-center">
                                <CheckboxCell
                                  checked={perm[key]}
                                  disabled={!canEdit || updating === perm.id}
                                  onToggle={() => handleToggle(perm, key)}
                                />
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </CardContainer>
    </div>
  );
}

function CheckboxCell({
  checked,
  disabled,
  onToggle,
}: {
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="inline-flex items-center justify-center cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onToggle}
        className="w-4 h-4 rounded border-slate-300 text-tuvia-primary focus:ring-tuvia-primary disabled:cursor-not-allowed disabled:opacity-60"
      />
    </label>
  );
}
