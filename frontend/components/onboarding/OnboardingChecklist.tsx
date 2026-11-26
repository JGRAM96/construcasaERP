"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { AppLink } from "@/components/ui/AppLink";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { useProjectsListQuery, useWorkersListQuery } from "@/hooks/apiQueries";
import {
  Banknote,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardList,
  Users,
  X,
} from "lucide-react";
import { usePermissions } from "@/hooks/useUserRole";
import { cn, toDateKeyLocal, toWeekStartParam } from "@/lib/utils";

const LS_DISMISS_PREFIX = "tuvia.onboarding_checklist.dismissed.";

type AttendanceDayFlags = {
  mon: boolean;
  tue: boolean;
  wed: boolean;
  thu: boolean;
  fri: boolean;
  sat: boolean;
};

function getWeekStartMonday(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return toDateKeyLocal(d);
}

function recordHasPresence(r: AttendanceDayFlags): boolean {
  return r.mon || r.tue || r.wed || r.thu || r.fri || r.sat;
}

/** Considera “hay asistencia” si algún día está marcado en las últimas semanas (API por semana). */
async function checkAnyAttendancePresence(
  projectId: string,
  opts: ReturnType<typeof getApiOptions>
): Promise<boolean> {
  let cursor = new Date();
  for (let i = 0; i < 20; i++) {
    const ws = getWeekStartMonday(cursor);
    try {
      const data = await apiClient.get<{ records: AttendanceDayFlags[] }>(
        `/projects/${projectId}/attendance?weekStart=${encodeURIComponent(toWeekStartParam(ws))}`,
        opts
      );
      const records = data.records ?? [];
      if (records.some(recordHasPresence)) return true;
    } catch {
      /* siguiente semana */
    }
    const prev = new Date(`${ws}T12:00:00`);
    prev.setDate(prev.getDate() - 7);
    cursor = prev;
  }
  return false;
}

function isDismissed(orgId: string): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(LS_DISMISS_PREFIX + orgId) === "1";
}

function setDismissed(orgId: string): void {
  localStorage.setItem(LS_DISMISS_PREFIX + orgId, "1");
}

export function OnboardingChecklist() {
  const pathname = usePathname();
  const attendancePayrollNavTag =
    pathname.includes("/attendance") || pathname.startsWith("/payroll")
      ? pathname
      : "";
  const {
    organizationId,
    permissions: p,
    loading: permsLoading,
    permissionsGateLoading,
  } = usePermissions();

  const [dismissed, setDismissedState] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [payrollCount, setPayrollCount] = useState<number | null>(null);
  const [payrollError, setPayrollError] = useState(false);
  const [attendanceHasPresence, setAttendanceHasPresence] = useState<boolean | null>(
    null
  );
  const [attendanceError, setAttendanceError] = useState(false);

  const canSeeFlow =
    !!organizationId &&
    p.projects.canView &&
    p.workers.canView &&
    p.attendance.canView &&
    p.payroll.canView;

  const {
    data: projectsData,
    isFetching: projectsFetching,
    isError: projectsError,
    refetch: refetchProjects,
  } = useProjectsListQuery(organizationId);
  const {
    data: workersData,
    isFetching: workersFetching,
    isError: workersError,
    refetch: refetchWorkers,
  } = useWorkersListQuery(organizationId);

  const firstProjectId = useMemo(() => {
    const list = projectsData?.projects as Array<{ id: string }> | undefined;
    return list?.[0]?.id ?? null;
  }, [projectsData]);

  const projectCount = (projectsData?.projects as unknown[] | undefined)?.length ?? 0;
  const workerCount = (workersData?.workers as unknown[] | undefined)?.length ?? 0;

  const loadError =
    projectsError || workersError
      ? "No se pudo cargar el progreso"
      : payrollError || attendanceError
        ? "No se pudo cargar el progreso"
        : null;

  const attendanceLoading =
    !!firstProjectId && canSeeFlow && attendanceHasPresence === null;

  const fetching =
    projectsFetching ||
    workersFetching ||
    (payrollCount === null && canSeeFlow) ||
    attendanceLoading;

  useEffect(() => {
    if (!organizationId) return;
    setDismissedState(isDismissed(organizationId));
  }, [organizationId]);

  const refetchProgress = useCallback(() => {
    if (!organizationId || !canSeeFlow) return;
    void refetchProjects();
    void refetchWorkers();
  }, [organizationId, canSeeFlow, refetchProjects, refetchWorkers]);

  useEffect(() => {
    if (permsLoading || permissionsGateLoading || !organizationId || !canSeeFlow) {
      return;
    }
    refetchProgress();
  }, [
    organizationId,
    canSeeFlow,
    permsLoading,
    permissionsGateLoading,
    refetchProgress,
  ]);

  useEffect(() => {
    if (!organizationId || !canSeeFlow) {
      setPayrollCount(null);
      return;
    }
    let cancel = false;
    setPayrollError(false);
    setPayrollCount(null);
    const opts = getApiOptions(organizationId);
    (async () => {
      try {
        const payrollRes = await apiClient.get<{ payrolls: unknown[] }>("/payroll", opts);
        if (!cancel) setPayrollCount((payrollRes.payrolls ?? []).length);
      } catch {
        if (!cancel) {
          setPayrollError(true);
          setPayrollCount(0);
        }
      }
    })();
    return () => {
      cancel = true;
    };
  }, [organizationId, canSeeFlow, attendancePayrollNavTag]);

  useEffect(() => {
    if (!organizationId || !canSeeFlow) {
      setAttendanceHasPresence(null);
      setAttendanceError(false);
      return;
    }
    if (!firstProjectId) {
      setAttendanceHasPresence(false);
      setAttendanceError(false);
      return;
    }

    let cancel = false;
    setAttendanceError(false);
    setAttendanceHasPresence(null);
    const opts = getApiOptions(organizationId);

    (async () => {
      try {
        const found = await checkAnyAttendancePresence(firstProjectId, opts);
        if (!cancel) setAttendanceHasPresence(found);
      } catch {
        if (!cancel) {
          setAttendanceError(true);
          setAttendanceHasPresence(false);
        }
      }
    })();

    return () => {
      cancel = true;
    };
  }, [organizationId, canSeeFlow, firstProjectId, attendancePayrollNavTag]);

  const handleDismiss = () => {
    if (!organizationId) return;
    setDismissed(organizationId);
    setDismissedState(true);
  };

  if (
    !organizationId ||
    permsLoading ||
    permissionsGateLoading ||
    !canSeeFlow ||
    dismissed
  ) {
    return null;
  }

  const hasProject = projectCount > 0;
  const hasWorkers = workerCount > 0;
  const hasAttendanceSaved = attendanceHasPresence === true;
  const hasPayroll = (payrollCount ?? 0) > 0;
  const allDone = hasProject && hasWorkers && hasAttendanceSaved && hasPayroll;

  if (allDone) {
    return null;
  }

  const attendanceHref =
    firstProjectId != null ? `/projects/${firstProjectId}/attendance` : "/projects";
  const canActAttendance = p.attendance.canCreate || p.attendance.canEdit;

  const steps = [
    {
      id: "project",
      done: hasProject,
      title: "Crear proyecto",
      description: "Registra tu obra para asignar personal y llevar el control.",
      href: "/projects",
      canAct: p.projects.canCreate,
      linkLabel: "obras" as const,
    },
    {
      id: "workers",
      done: hasWorkers,
      title: "Agregar trabajadores",
      description: "Da de alta al personal en la organización.",
      href: "/workers",
      canAct: p.workers.canCreate,
      linkLabel: "personal" as const,
    },
    {
      id: "attendance",
      done: hasAttendanceSaved,
      title: "Registrar asistencia",
      description: "Marca la asistencia diaria por trabajador en la obra.",
      href: attendanceHref,
      canAct: canActAttendance && !!firstProjectId,
      linkLabel: "asistencia" as const,
    },
    {
      id: "payroll",
      done: hasPayroll,
      title: "Genera tu nómina con base en asistencias reales",
      description: "Desde Nóminas, genera el período con los registros guardados.",
      href: "/payroll",
      canAct: p.payroll.canCreate,
      linkLabel: "nóminas" as const,
    },
  ] as const;

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <section
      className="mb-5 rounded-xl border border-tuvia-primary/20 bg-gradient-to-br from-white to-tuvia-primary/5 shadow-sm overflow-hidden"
      aria-labelledby="onboarding-checklist-title"
    >
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-tuvia-primary/10 bg-white/80">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-tuvia-primary/10 text-tuvia-primary">
            <ClipboardList className="w-5 h-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <h2
              id="onboarding-checklist-title"
              className="text-sm font-semibold text-tuvia-dark"
            >
              Primeros pasos
            </h2>
            <p className="text-xs text-tuvia-dark/65 mt-0.5">
              Completa estos pasos para sacar partido a Tuvia con tu primera nómina.
            </p>
            <p className="text-xs font-medium text-tuvia-primary mt-1 tabular-nums">
              {completedCount} de {steps.length} listos
              {fetching ? " · actualizando…" : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-2 rounded-lg text-tuvia-dark/50 hover:bg-slate-100 hover:text-tuvia-dark"
            aria-expanded={!collapsed}
            aria-controls="onboarding-checklist-steps"
          >
            {collapsed ? (
              <ChevronDown className="w-5 h-5" />
            ) : (
              <ChevronUp className="w-5 h-5" />
            )}
            <span className="sr-only">{collapsed ? "Expandir" : "Contraer"}</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-2 rounded-lg text-tuvia-dark/50 hover:bg-slate-100 hover:text-tuvia-dark"
            title="Ocultar checklist"
          >
            <X className="w-5 h-5" />
            <span className="sr-only">Ocultar</span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <div id="onboarding-checklist-steps" className="px-4 py-3 space-y-2">
          {loadError && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5">
              {loadError}
            </p>
          )}
          <ol className="space-y-2 list-none m-0 p-0">
            {steps.map((step, index) => {
              const Icon =
                step.id === "project"
                  ? Building2
                  : step.id === "workers"
                    ? Users
                    : step.id === "attendance"
                      ? ClipboardList
                      : Banknote;
              return (
                <li
                  key={step.id}
                  className={cn(
                    "flex gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                    step.done
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-200 bg-white"
                  )}
                >
                  <span className="shrink-0 pt-0.5" aria-hidden>
                    {step.done ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-tuvia-dark/50 tabular-nums">
                        {index + 1}.
                      </span>
                      <Icon className="w-3.5 h-3.5 text-tuvia-dark/40 shrink-0" aria-hidden />
                      <span className="text-sm font-semibold text-tuvia-dark">
                        {step.title}
                      </span>
                      {step.done && (
                        <span className="text-xs font-medium text-emerald-700">Hecho</span>
                      )}
                    </div>
                    <p className="text-xs text-tuvia-dark/60 mt-1">{step.description}</p>
                    {!step.done && (
                      <div className="mt-2">
                        {step.canAct ? (
                          <AppLink
                            href={step.href}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-tuvia-primary hover:underline"
                          >
                            Ir a {step.linkLabel}
                          </AppLink>
                        ) : (
                          <span className="text-xs text-tuvia-dark/45">
                            {step.id === "attendance" && !firstProjectId
                              ? "Primero crea un proyecto para registrar asistencia en una obra."
                              : "Pide a un administrador que complete este paso o te asigne permisos."}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
