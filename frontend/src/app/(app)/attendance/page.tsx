"use client";

import { useEffect, useMemo, useState } from "react";
import { AppLink } from "@/components/ui/AppLink";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { toDateKeyLocal, toWeekStartParam, cn } from "@/lib/utils";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { isAccountAdminRole } from "@/lib/accountRole";
import { useProjectsListQuery } from "@/hooks/apiQueries";

type AttendanceRecord = {
  workerId: string;
  worker?: { id: string; name: string; position: string };
  mon: boolean;
  tue: boolean;
  wed: boolean;
  thu: boolean;
  fri: boolean;
  sat: boolean;
};

type ProjectWithResident = {
  id: string;
  name: string;
  residentUser?: { id: string; name: string | null; email?: string | null } | null;
};

type ProjectAttendanceState = {
  records: AttendanceRecord[];
  loading: boolean;
  saving: boolean;
  error: string | null;
};

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat"] as const;
const DAY_LABELS: Record<(typeof DAYS)[number], string> = {
  mon: "Lun",
  tue: "Mar",
  wed: "Mié",
  thu: "Jue",
  fri: "Vie",
  sat: "Sáb",
};

function getWeekStart(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return toDateKeyLocal(d);
}

export default function AttendanceOverviewPage() {
  const { organizationId, role, user } = useUserRole();
  const { permissions: p, loading: roleLoading } = usePermissions();
  const canViewAttendance =
    p.attendance.canView || p.attendance.canCreate || p.attendance.canEdit;
  const canEditAttendance = p.attendance.canCreate || p.attendance.canEdit;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [projectState, setProjectState] = useState<Record<string, ProjectAttendanceState>>({});
  const {
    data: projectsData,
    isPending: projectsPending,
    isError: projectsIsError,
    error: projectsError,
  } = useProjectsListQuery(organizationId);

  const projects = useMemo(() => {
    const list = (projectsData?.projects as ProjectWithResident[] | undefined) ?? [];
    if (isAccountAdminRole(role)) return list;
    if (role === "compras") return list;
    if (role === "residente") {
      const uid = String(user?.id ?? "");
      return list.filter((proj) => proj.residentUser?.id === uid);
    }
    return [];
  }, [projectsData, role, user?.id]);

  useEffect(() => {
    if (projects.length === 0) {
      setProjectState({});
      return;
    }
    setProjectState((prev) => {
      const next: Record<string, ProjectAttendanceState> = {};
      for (const proj of projects) {
        next[proj.id] = prev[proj.id] ?? {
          records: [],
          loading: true,
          saving: false,
          error: null,
        };
      }
      return next;
    });

    let cancelled = false;
    for (const proj of projects) {
      void (async () => {
        setProjectState((prev) => ({
          ...prev,
          [proj.id]: {
            ...(prev[proj.id] ?? { records: [], saving: false }),
            loading: true,
            error: null,
          },
        }));
        try {
          const data = await apiClient.get<{ records: AttendanceRecord[] }>(
            `/projects/${proj.id}/attendance?weekStart=${encodeURIComponent(toWeekStartParam(weekStart))}`,
            opts
          );
          if (cancelled) return;
          setProjectState((prev) => ({
            ...prev,
            [proj.id]: {
              ...(prev[proj.id] ?? { saving: false }),
              records: data.records ?? [],
              loading: false,
              error: null,
            },
          }));
        } catch (e) {
          if (cancelled) return;
          setProjectState((prev) => ({
            ...prev,
            [proj.id]: {
              ...(prev[proj.id] ?? { records: [], saving: false }),
              loading: false,
              error: e instanceof Error ? e.message : "Error al cargar asistencia",
            },
          }));
        }
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [projects, weekStart, opts]);

  const handleToggle = (
    projectId: string,
    workerId: string,
    day: (typeof DAYS)[number]
  ) => {
    setProjectState((prev) => ({
      ...prev,
      [projectId]: {
        ...(prev[projectId] ?? { records: [], loading: false, saving: false, error: null }),
        records: (prev[projectId]?.records ?? []).map((r) =>
          r.workerId === workerId ? { ...r, [day]: !r[day] } : r
        ),
      },
    }));
  };

  const handleSaveProject = async (projectId: string) => {
    const state = projectState[projectId];
    if (!state || state.records.length === 0) return;
    setProjectState((prev) => ({
      ...prev,
      [projectId]: {
        ...prev[projectId],
        saving: true,
        error: null,
      },
    }));
    try {
      const data = await apiClient.put<{ records: AttendanceRecord[] }>(
        `/projects/${projectId}/attendance`,
        {
          weekStart: toWeekStartParam(weekStart),
          records: state.records.map((r) => ({
            workerId: r.workerId,
            mon: r.mon,
            tue: r.tue,
            wed: r.wed,
            thu: r.thu,
            fri: r.fri,
            sat: r.sat,
          })),
        },
        opts
      );
      setProjectState((prev) => ({
        ...prev,
        [projectId]: {
          ...prev[projectId],
          records: data.records ?? [],
          saving: false,
          error: null,
        },
      }));
    } catch (e) {
      setProjectState((prev) => ({
        ...prev,
        [projectId]: {
          ...prev[projectId],
          saving: false,
          error: e instanceof Error ? e.message : "Error al guardar asistencia",
        },
      }));
    }
  };

  const prevWeek = () => {
    const d = new Date(weekStart + "T12:00:00");
    d.setDate(d.getDate() - 7);
    setWeekStart(toDateKeyLocal(d));
  };

  const nextWeek = () => {
    const d = new Date(weekStart + "T12:00:00");
    d.setDate(d.getDate() + 7);
    setWeekStart(toDateKeyLocal(d));
  };

  if (!roleLoading && !canViewAttendance) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <AppLink
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver
        </AppLink>
        <CardContainer>
          <p className="text-tuvia-dark/60 text-center py-8">
            No tienes permiso para acceder a esta sección.
          </p>
        </CardContainer>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <AppLink
        href="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver
      </AppLink>

      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-xl font-semibold text-tuvia-dark">Asistencia</h1>
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white">
          <button
            type="button"
            onClick={prevWeek}
            className="px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            ←
          </button>
          <span className="px-3 py-2 text-sm font-medium text-tuvia-dark">
            Semana {weekStart}
          </span>
          <button
            type="button"
            onClick={nextWeek}
            className="px-3 py-2 text-sm font-medium hover:bg-slate-50"
          >
            →
          </button>
        </div>
      </div>

      <CardContainer>
        <p className="text-sm text-slate-700">
          Cada residente solo puede consultar y capturar asistencia de las obras donde fue
          asignado como responsable. Administradores y usuarios de compras con permiso de asistencia
          pueden revisar todas las obras.
        </p>
      </CardContainer>

      {projectsPending ? (
        <CardContainer>
          <p className="text-tuvia-dark/60 py-8 text-center">Cargando obras…</p>
        </CardContainer>
      ) : projectsIsError ? (
        <CardContainer>
          <p className="text-red-700 py-8 text-center">
            {projectsError instanceof Error ? projectsError.message : "Error al cargar obras"}
          </p>
        </CardContainer>
      ) : projects.length === 0 ? (
        <CardContainer>
          <p className="text-tuvia-dark/60 py-8 text-center">
            No hay obras visibles para tu usuario en esta sección.
          </p>
        </CardContainer>
      ) : (
        <div className="space-y-5">
          {projects.map((proj) => {
            const state = projectState[proj.id] ?? {
              records: [],
              loading: true,
              saving: false,
              error: null,
            };
            return (
              <CardContainer key={proj.id} className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-base font-semibold text-tuvia-dark">{proj.name}</h2>
                    <p className="text-xs text-slate-500">
                      Residente asignado:{" "}
                      {proj.residentUser?.name ??
                        proj.residentUser?.email ??
                        "Sin asignar"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <AppLink
                      href={`/projects/${proj.id}/attendance`}
                      className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Ver detalle
                    </AppLink>
                    <PrimaryButton
                      onClick={() => void handleSaveProject(proj.id)}
                      disabled={
                        !canEditAttendance ||
                        state.saving ||
                        state.loading ||
                        state.records.length === 0
                      }
                    >
                      {state.saving ? "Guardando…" : "Guardar"}
                    </PrimaryButton>
                  </div>
                </div>

                {state.error && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                    {state.error}
                  </div>
                )}

                {state.loading ? (
                  <p className="text-tuvia-dark/60 py-6 text-center">Cargando asistencia…</p>
                ) : state.records.length === 0 ? (
                  <p className="text-tuvia-dark/60 py-6 text-center">
                    No hay trabajadores asignados en esta obra.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200">
                          <th className="text-left py-3 px-4 font-medium text-tuvia-dark">
                            Trabajador
                          </th>
                          {DAYS.map((d) => (
                            <th
                              key={d}
                              className="text-center py-3 px-2 font-medium text-tuvia-dark min-w-[3rem]"
                            >
                              {DAY_LABELS[d]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {state.records.map((r) => (
                          <tr key={r.workerId} className="border-b border-slate-100">
                            <td className="py-3 px-4">
                              {r.worker?.name ?? r.workerId}
                              {r.worker?.position && (
                                <span className="block text-xs text-tuvia-dark/60">
                                  {r.worker.position}
                                </span>
                              )}
                            </td>
                            {DAYS.map((d) => (
                              <td key={d} className={cn("text-center py-2 px-2 align-middle")}>
                                <input
                                  type="checkbox"
                                  checked={r[d]}
                                  onChange={() => handleToggle(proj.id, r.workerId, d)}
                                  className="w-4 h-4 rounded border-slate-300 text-tuvia-primary focus:ring-tuvia-primary"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContainer>
            );
          })}
        </div>
      )}
    </div>
  );
}
