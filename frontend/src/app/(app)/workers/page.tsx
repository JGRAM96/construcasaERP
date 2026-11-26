"use client";

import { useState, useMemo } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { ArrowLeft, Trash2, X, UserPlus } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { queryKeys, useWorkersListQuery } from "@/hooks/apiQueries";
import { QueryListRefreshHint } from "@/components/ui/QueryListRefreshHint";
import { useAppToast } from "@/components/ui/AppToastProvider";
import { CardContainer } from "@/components/ui/CardContainer";

type Worker = {
  id: string;
  name: string;
  position: string;
  weeklySalary: number | string;
  assignments?: Array<{
    project: { id: string; name: string };
  }>;
};

export default function WorkersListPage() {
  const queryClient = useQueryClient();
  const { showToast } = useAppToast();
  const router = useAppRouter();
  const { organizationId } = useUserRole();
  const { permissions: p, loading: roleLoading } = usePermissions();
  const wp = p.workers;
  const canMutateWorkers = wp.canCreate || wp.canEdit || wp.canDelete;
  const canSeeWorkers = wp.canView || canMutateWorkers;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const {
    data,
    isPending: listPending,
    isRefetching: listRefetching,
    isError: listErrorFlag,
    error: queryError,
  } = useWorkersListQuery(organizationId);
  const workers: Worker[] = (data?.workers as Worker[] | undefined) ?? [];
  const loading = listPending;
  const listError = listErrorFlag
    ? (queryError instanceof Error ? queryError.message : "Error al cargar")
    : null;
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [workerToDelete, setWorkerToDelete] = useState<Worker | null>(null);

  const deleteWorkerMutation = useMutation({
    mutationKey: ["app", "workers", "delete"],
    mutationFn: (workerId: string) =>
      apiClient.delete(`/workers/${workerId}`, opts),
    onMutate: async (workerId) => {
      if (!organizationId) return;
      const listKey = queryKeys.workers(organizationId);
      await queryClient.cancelQueries({ queryKey: listKey, exact: true });
      const previous = queryClient.getQueryData<{ workers: Worker[] }>(listKey);
      queryClient.setQueryData(listKey, (old) => ({
        workers: ((old as { workers: Worker[] } | undefined)?.workers ?? []).filter(
          (w) => w.id !== workerId
        ),
      }));
      return { previous } as { previous: unknown };
    },
    onError: (e, _id, context) => {
      if (organizationId && context?.previous !== undefined) {
        queryClient.setQueryData(
          queryKeys.workers(organizationId),
          context.previous as { workers: Worker[] }
        );
      }
      const hadSnapshot = context?.previous !== undefined;
      showToast({
        variant: "error",
        title: "No se pudo eliminar el trabajador",
        description: e instanceof Error ? e.message : undefined,
        wasRollback: hadSnapshot,
      });
    },
    onSuccess: (_void, workerId) => {
      if (organizationId) {
        queryClient.removeQueries({
          queryKey: queryKeys.workerProfile(organizationId, workerId),
          exact: true,
        });
      }
      setDeleteModalOpen(false);
      setWorkerToDelete(null);
      showToast({ variant: "success", title: "Trabajador eliminado" });
    },
  });

  const handleDelete = () => {
    if (!workerToDelete) return;
    deleteWorkerMutation.mutate(workerToDelete.id);
  };

  const openDeleteModal = (w: Worker, e: React.MouseEvent) => {
    e.stopPropagation();
    setWorkerToDelete(w);
    setDeleteModalOpen(true);
  };

  if (!roleLoading && !canSeeWorkers) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <AppLink
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </AppLink>
        <CardContainer>
          <p className="text-tuvia-dark/60 text-center py-8">
            No tienes permiso para ver el personal.
          </p>
        </CardContainer>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <AppLink
        href="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver
      </AppLink>

      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-xl font-semibold text-tuvia-dark">Personal</h1>
          <QueryListRefreshHint show={listRefetching} />
        </div>
        {wp.canCreate && (
          <AppLink
            href="/workers/new"
            className="inline-flex items-center gap-2 rounded-lg bg-tuvia-primary px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-tuvia-primary/90"
          >
            <UserPlus className="w-4 h-4" />
            Añadir trabajador
          </AppLink>
        )}
      </div>

      {listError && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {listError}
        </div>
      )}

      <CardContainer>
        {loading ? (
          <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
        ) : workers.length === 0 ? (
          <p className="text-tuvia-dark/60 py-8 text-center">
            No hay personal registrado.
            {wp.canCreate && (
              <>
                {" "}
                <AppLink href="/workers/new" className="text-tuvia-primary hover:underline font-medium">
                  Añadir trabajador
                </AppLink>
              </>
            )}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left">
                  <th className="py-3 px-4 font-medium text-tuvia-dark">Nombre</th>
                  <th className="py-3 px-4 font-medium text-tuvia-dark">Puesto</th>
                  <th className="py-3 px-4 font-medium text-tuvia-dark">Obra</th>
                  {(wp.canEdit || wp.canDelete) && (
                    <th className="py-3 px-4 font-medium text-tuvia-dark text-right min-w-[80px]">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {workers.map((worker) => (
                  <tr
                    key={worker.id}
                    className="border-b border-slate-100 last:border-0 transition-colors hover:bg-slate-50 cursor-pointer"
                    onClick={() => router.push(`/workers/${worker.id}`)}
                  >
                    <td className="py-3 px-4 font-medium text-tuvia-dark">
                      <AppLink
                        href={`/workers/${worker.id}`}
                        className="text-tuvia-primary hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {worker.name}
                      </AppLink>
                    </td>
                    <td className="py-3 px-4 text-tuvia-dark">{worker.position}</td>
                    <td className="py-3 px-4 text-tuvia-dark/70">
                      {worker.assignments?.length
                        ? worker.assignments.map((a) => a.project.name).join(", ")
                        : "—"}
                    </td>
                    {wp.canDelete && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => openDeleteModal(worker, e)}
                          className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                          title="Eliminar trabajador"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContainer>

      {deleteModalOpen && workerToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !deleteWorkerMutation.isPending && (setDeleteModalOpen(false), setWorkerToDelete(null))}
        >
          <div
            className="rounded-xl border border-slate-200 bg-white shadow-lg w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-tuvia-dark">Eliminar trabajador</h2>
              <button
                type="button"
                onClick={() =>
                  !deleteWorkerMutation.isPending &&
                  (setDeleteModalOpen(false), setWorkerToDelete(null))}
                className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-tuvia-dark/80 mb-6">
              ¿Estás seguro de que deseas eliminar a <strong>{workerToDelete.name}</strong>?
              Esta acción no se puede deshacer. Se eliminarán sus asignaciones, documentos, asistencia y registros de nómina asociados.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() =>
                  !deleteWorkerMutation.isPending &&
                  (setDeleteModalOpen(false), setWorkerToDelete(null))}
                disabled={deleteWorkerMutation.isPending}
                className="flex-1 px-4 py-2 rounded-lg border border-slate-200 text-tuvia-dark hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteWorkerMutation.isPending}
                className="flex-1 px-4 py-2 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-50"
              >
                {deleteWorkerMutation.isPending ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
