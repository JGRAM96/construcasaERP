"use client";

import { useEffect, useState } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { useAppRouter } from "@/hooks/useAppRouter";
import { ArrowLeft, UserPlus } from "lucide-react";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { useProjectsListQuery } from "@/hooks/apiQueries";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

type Project = { id: string; name: string };

export default function NewWorkerPage() {
  const router = useAppRouter();
  const { organizationId } = useUserRole();
  const { permissions: p, loading: roleLoading } = usePermissions();
  const {
    data: projectsRes,
    isPending: listPending,
    isError,
    error: queryError,
  } = useProjectsListQuery(organizationId);
  const projects: Project[] =
    (projectsRes?.projects as Project[] | undefined) ?? [];
  const [projectId, setProjectId] = useState("");
  const error =
    isError && queryError
      ? queryError instanceof Error
        ? queryError.message
        : "Error al cargar obras"
      : null;
  const loading = listPending;

  useEffect(() => {
    if (projects.length === 1) {
      setProjectId(projects[0].id);
    }
  }, [projects]);

  if (!roleLoading && !p.workers.canCreate) {
    return (
      <div className="max-w-lg mx-auto space-y-6">
        <AppLink
          href="/workers"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </AppLink>
        <CardContainer>
          <p className="text-tuvia-dark/60 text-center py-6">
            No tienes permiso para dar de alta trabajadores.
          </p>
        </CardContainer>
      </div>
    );
  }

  const handleContinue = () => {
    if (!projectId) return;
    router.push(`/projects/${projectId}/workers?add=1`);
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <AppLink
        href="/workers"
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver al personal
      </AppLink>

      <div className="flex items-center gap-2">
        <UserPlus className="w-6 h-6 text-tuvia-primary" />
        <h1 className="text-xl font-semibold text-tuvia-dark">Añadir trabajador</h1>
      </div>

      <CardContainer className="space-y-4">
        <p className="text-sm text-tuvia-dark/70">
          Los trabajadores se crean en el contexto de una obra. Elige la obra y continúa al formulario de alta.
        </p>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-tuvia-dark/60 py-4">Cargando obras…</p>
        ) : projects.length === 0 ? (
          <p className="text-sm text-tuvia-dark/60">
            No hay obras.{" "}
            <AppLink href="/projects" className="text-tuvia-primary hover:underline font-medium">
              Crea una obra primero
            </AppLink>
            .
          </p>
        ) : (
          <>
            <div>
              <label htmlFor="worker-project" className="block text-sm font-medium text-tuvia-dark mb-1.5">
                Obra
              </label>
              <select
                id="worker-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm"
              >
                <option value="">Selecciona una obra…</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <PrimaryButton type="button" onClick={handleContinue} disabled={!projectId}>
              Continuar al formulario
            </PrimaryButton>
          </>
        )}
      </CardContainer>
    </div>
  );
}
