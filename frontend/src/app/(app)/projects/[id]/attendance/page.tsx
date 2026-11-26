"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams } from "next/navigation";
import { AppLink } from "@/components/ui/AppLink";
import { ArrowLeft } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { toWeekStartParam, toDateKeyLocal, cn } from "@/lib/utils";
import { usePermissions, useUserRole } from "@/hooks/useUserRole";
import { useIsDemoRoute } from "@/hooks/useIsDemoRoute";
import { CardContainer } from "@/components/ui/CardContainer";
import { PrimaryButton } from "@/components/ui/PrimaryButton";

type AttendanceRecord = {
  workerId: string;
  projectId?: string;
  organizationId?: string;
  worker?: { id: string; name: string; position: string };
  mon: boolean;
  tue: boolean;
  wed: boolean;
  thu: boolean;
  fri: boolean;
  sat: boolean;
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

/** Solo demo: aviso al pasar el cursor sobre día sin asistencia. */
const DEMO_ABSENCE_HINT =
  "Este tipo de registro suele generar errores en nómina";

function getWeekStart(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return toDateKeyLocal(d);
}

export default function ProjectAttendancePage() {
  const params = useParams();
  const id = params.id as string;
  const isDemoRoute = useIsDemoRoute();
  const { organizationId } = useUserRole();
  const { permissions: p, loading: roleLoading } = usePermissions();
  const canEditAttendance = p.attendance.canCreate || p.attendance.canEdit;
  const opts = useMemo(() => getApiOptions(organizationId), [organizationId]);
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await apiClient.get<{ records: AttendanceRecord[] }>(
          `/projects/${id}/attendance?weekStart=${encodeURIComponent(toWeekStartParam(weekStart))}`,
          opts
        );
        setRecords(data.records ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al cargar");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, weekStart, opts]);

  const handleToggle = (workerId: string, day: (typeof DAYS)[number]) => {
    setRecords((prev) =>
      prev.map((r) =>
        r.workerId === workerId ? { ...r, [day]: !r[day] } : r
      )
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const data = await apiClient.put<{ records: AttendanceRecord[] }>(
        `/projects/${id}/attendance`,
        {
          weekStart: toWeekStartParam(weekStart),
          records: records.map((r) => ({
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
      setRecords(data.records ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al guardar");
    } finally {
      setSaving(false);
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

  if (!roleLoading && !canEditAttendance) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <AppLink
          href={`/projects/${id}`}
          className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al proyecto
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
    <div className="max-w-5xl mx-auto space-y-6">
      <AppLink
        href={`/projects/${id}`}
        className="inline-flex items-center gap-2 text-sm text-tuvia-dark/70 hover:text-tuvia-dark"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver al proyecto
      </AppLink>

      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-xl font-semibold text-tuvia-dark">Asistencia</h1>
        <div className="flex items-center gap-3">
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
          <PrimaryButton onClick={handleSave} disabled={saving}>
            {saving ? "Guardando…" : "Guardar"}
          </PrimaryButton>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <CardContainer>
        {loading ? (
          <p className="text-tuvia-dark/60 py-8 text-center">Cargando…</p>
        ) : records.length === 0 ? (
          <p className="text-tuvia-dark/60 py-8 text-center">
            No hay trabajadores. Agrega personal en la sección Personal.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 font-medium text-tuvia-dark">Trabajador</th>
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
                {records.map((r) => (
                  <tr key={r.workerId} className="border-b border-slate-100">
                    <td className="py-3 px-4">
                      {r.worker?.name ?? r.workerId}
                      {r.worker?.position && (
                        <span className="block text-xs text-tuvia-dark/60">{r.worker.position}</span>
                      )}
                    </td>
                    {DAYS.map((d) => {
                      const absent = !r[d];
                      const showProblemCue = isDemoRoute && absent;
                      return (
                        <td
                          key={d}
                          title={showProblemCue ? DEMO_ABSENCE_HINT : undefined}
                          aria-label={
                            showProblemCue
                              ? `${DAY_LABELS[d]}: sin registro de trabajo. ${DEMO_ABSENCE_HINT}`
                              : undefined
                          }
                          className={cn(
                            "text-center py-2 px-2 align-middle",
                            showProblemCue &&
                              "rounded-md bg-slate-100/90 outline outline-1 outline-rose-200/40 -outline-offset-1"
                          )}
                        >
                          <label className="inline-flex cursor-pointer items-center justify-center gap-1">
                            {showProblemCue && (
                              <span
                                className="text-xs leading-none text-rose-500/75 tabular-nums select-none"
                                aria-hidden
                              >
                                ✖
                              </span>
                            )}
                            <input
                              type="checkbox"
                              checked={r[d]}
                              onChange={() => handleToggle(r.workerId, d)}
                              className="w-4 h-4 rounded border-slate-300 text-tuvia-primary focus:ring-tuvia-primary"
                            />
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContainer>
    </div>
  );
}
