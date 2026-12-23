"use client";

import { useState } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { FormField } from "@/components/ui/FormField";
import { QueryListRefreshHint } from "@/components/ui/QueryListRefreshHint";
import { useAppToast } from "@/components/ui/AppToastProvider";
import { apiClient } from "@/lib/apiClient";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { queryKeys, useProjectsListQuery } from "@/hooks/apiQueries";

type Project = {
  id: string;
  name: string;
  clientName: string;
  location: string | null;
  budgetAmount?: number | string;
  startDate: string | null;
  endDate: string | null;
  status: string;
  createdAt: string;
};

function formatCurrency(value: number | string): string {
  const n = typeof value === "string" ? parseFloat(value) : value;
  if (isNaN(n)) return "—";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(n);
}

export default function ProjectsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useAppToast();
  const { organizationId, loading: userRoleLoading } = useUserRole();
  const { permissions: p } = usePermissions();
  const {
    data,
    isPending: listPending,
    isRefetching: listRefetching,
    isError,
    error: queryError,
  } = useProjectsListQuery(organizationId);
  const projects: Project[] = (data?.projects as Project[] | undefined) ?? [];

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    clientName: "",
    location: "",
    budgetAmount: "",
    startDate: "",
    endDate: "",
  });

  const listError = isError
    ? (queryError instanceof Error ? queryError.message : "Error al cargar obras")
    : null;

  const createProjectMutation = useMutation({
    mutationKey: ["app", "projects", "create"],
    mutationFn: (payload: {
      name: string;
      clientName: string;
      location?: string;
      budgetAmount: number;
      startDate?: string;
      endDate?: string;
    }) =>
      apiClient.post<Project>("/projects", payload, { organizationId: organizationId! }),
    onMutate: async (newProjectInput) => {
      if (!organizationId) return;
      const key = queryKeys.projects(organizationId);
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      const previous = queryClient.getQueryData<{ projects: Project[] }>(key);
      const tempId = `__optimistic__${Date.now()}`;
      const optimistic: Project = {
        id: tempId,
        name: newProjectInput.name,
        clientName: newProjectInput.clientName,
        location: newProjectInput.location ?? null,
        budgetAmount: newProjectInput.budgetAmount,
        startDate: newProjectInput.startDate ?? null,
        endDate: newProjectInput.endDate ?? null,
        status: "active",
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(key, (old) => ({
        projects: [optimistic, ...((old as { projects: Project[] } | undefined)?.projects ?? [])],
      }));
      return { previous, tempId } as { previous: unknown; tempId: string };
    },
    onError: (e, _vars, context) => {
      if (organizationId && context?.previous !== undefined) {
        queryClient.setQueryData(
          queryKeys.projects(organizationId),
          context.previous as { projects: Project[] }
        );
      }
      const hadSnapshot = context?.previous !== undefined;
      showToast({
        variant: "error",
        title: "No se pudo crear la obra",
        description: e instanceof Error ? e.message : undefined,
        wasRollback: hadSnapshot,
      });
    },
    onSuccess: (created, _vars, context) => {
      if (!organizationId) return;
      const key = queryKeys.projects(organizationId);
      queryClient.setQueryData(key, (old) => {
        const list = (old as { projects: Project[] } | undefined)?.projects ?? [];
        const without = list.filter((p) => p.id !== context?.tempId);
        const next = without.filter((p) => p.id !== created.id);
        return { projects: [created, ...next] };
      });
      setFormData({
        name: "",
        clientName: "",
        location: "",
        budgetAmount: "",
        startDate: "",
        endDate: "",
      });
      setModalOpen(false);
      showToast({ variant: "success", title: "Obra creada" });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) {
      setSubmitError("Debes pertenecer a una organización. Créala en Configuración.");
      return;
    }
    setSubmitError(null);
    createProjectMutation.mutate({
      name: formData.name.trim(),
      clientName: formData.clientName.trim(),
      location: formData.location.trim() || undefined,
      budgetAmount: formData.budgetAmount ? parseFloat(formData.budgetAmount) : 0,
      startDate: formData.startDate.trim() || undefined,
      endDate: formData.endDate.trim() || undefined,
    });
  };

  if (userRoleLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <p className="text-tuvia-dark/60">Cargando obras…</p>
      </div>
    );
  }

  if (!organizationId) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <h1 className="text-xl font-semibold text-tuvia-dark">Obras</h1>
        <p className="text-tuvia-dark/60">
          Necesitas una organización para ver y crear obras. Configúrala en Configuración.
        </p>
      </div>
    );
  }

  if (listPending && projects.length === 0) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <p className="text-tuvia-dark/60">Cargando obras…</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-xl font-semibold text-tuvia-dark">Obras</h1>
          <QueryListRefreshHint show={listRefetching} />
        </div>
        {p.projects.canCreate && (
          <PrimaryButton onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" />
            Crear obra
          </PrimaryButton>
        )}
      </div>

      {(listError || submitError) && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-red-700 text-sm">
          {listError || submitError}
        </div>
      )}

      {projects.length === 0 && !listError ? (
        <CardContainer>
          <p className="text-tuvia-dark/60 text-center py-8">
            No hay obras. Crea una con el botón &quot;Crear obra&quot;.
          </p>
        </CardContainer>
      ) : (
        <div className="grid gap-4">
          {projects.map((proj) => (
            <AppLink key={proj.id} href={`/projects/${proj.id}`}>
              <CardContainer className="hover:shadow-md transition-shadow cursor-pointer">
                <div className="flex justify-between items-start gap-4">
                  <div>
                    <h2 className="font-semibold text-tuvia-dark">{proj.name}</h2>
                    <p className="text-sm text-tuvia-dark/70 mt-0.5">
                      Cliente: {proj.clientName}
                    </p>
                    {proj.location && (
                      <p className="text-sm text-tuvia-dark/60 mt-0.5">
                        {proj.location}
                      </p>
                    )}
                  </div>
                  {proj.budgetAmount != null && (
                    <div className="text-right">
                      <p className="font-medium text-tuvia-dark">
                        {formatCurrency(proj.budgetAmount)}
                      </p>
                      <p className="text-xs text-tuvia-dark/50">Presupuesto</p>
                    </div>
                  )}
                </div>
              </CardContainer>
            </AppLink>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-tuvia-dark">Nueva obra</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField label="Nombre" required>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Ej. Edificio Centro"
                />
              </FormField>
              <FormField label="Cliente" required>
                <input
                  type="text"
                  value={formData.clientName}
                  onChange={(e) => setFormData((prev) => ({ ...prev, clientName: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Ej. Constructora SA"
                />
              </FormField>
              <FormField label="Ubicación">
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) => setFormData((prev) => ({ ...prev, location: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Ej. CDMX"
                />
              </FormField>
              <FormField label="Presupuesto (MXN)" required>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.budgetAmount}
                  onChange={(e) => setFormData((prev) => ({ ...prev, budgetAmount: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  placeholder="Ej. 1500000"
                />
              </FormField>
              <FormField label="Fecha inicio">
                <input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData((prev) => ({ ...prev, startDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </FormField>
              <FormField label="Fecha fin">
                <input
                  type="date"
                  value={formData.endDate}
                  onChange={(e) => setFormData((prev) => ({ ...prev, endDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </FormField>
              <div className="flex gap-3 pt-2">
                <PrimaryButton
                  type="submit"
                  disabled={createProjectMutation.isPending}
                >
                  {createProjectMutation.isPending ? "Guardando…" : "Crear obra"}
                </PrimaryButton>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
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
