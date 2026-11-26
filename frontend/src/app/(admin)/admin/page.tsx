"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/apiClient";

type AdminMetrics = {
  totalOrganizations: number;
  activeSubscriptions: number;
  pastDueSubscriptions: number;
  trialOrganizations: number;
};

type AdminOrg = {
  id: string;
  name: string;
  planType: string;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
  createdAt: string | null;
};

type StripeFailureRow = {
  eventType: string;
  receivedAt: string;
};

type SystemErrorRow = {
  id: string;
  message: string;
  current_route: string;
  created_at: string;
  user_email: string | null;
};

type RevenueRiskRow = {
  id: string;
  name: string;
  subscriptionStatus: string | null;
  currentPeriodEnd: string | null;
};

type MrrResponse = { mrr: number; activeSubscriptions: number };
type ChurnResponse = { churnCount: number };
type ConversionResponse = { total: number; paying: number; trial: number };
type UsageRiskUsageRow = {
  id: string;
  name: string;
  projectCount: number;
  payrollCount: number;
  subscriptionStatus: string | null;
};

type AutomationActivityRow = {
  id: string;
  organizationId: string;
  organizationName: string;
  action: string;
  date: string;
};

type ConversionSignalRow = {
  organizationId: string;
  organizationName: string;
  lastAutomationType: string;
};

type AdminPriorityRow = {
  id: string;
  name: string;
  score: number;
  reason: string;
  reasons: string[];
  recommendedAction: string;
  usageScore: string;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
};

type AdminOperations = {
  generatedAt: string;
  windowDays: number;
  queue: {
    pending: number;
    running: number;
    maxPending: number;
    concurrency: number;
    debug: boolean;
  };
  feedback: {
    windowCount: number;
    recent: Array<{
      id: string;
      userEmail: string | null;
      currentRoute: string;
      message: string;
      hasTechnicalContext: boolean;
      technicalContextPreview: string | null;
      createdAt: string;
    }>;
  };
  demoRequests: {
    windowCount: number;
    recent: Array<{
      id: string;
      name: string;
      email: string;
      hasPhone: boolean;
      hasMessage: boolean;
      createdAt: string;
    }>;
  };
  payrollPdf: {
    samples: number;
    avgTotalMs: number;
    slowCount: number;
    recent: Array<{
      id: string;
      payrollId: string;
      organizationId: string;
      employeesCount: number;
      combinedTimeMs: number;
      backgroundTimeMs: number;
      totalTimeMs: number;
      createdAt: string;
    }>;
  };
  readiness: Record<string, string | null>;
};

const OPERATIONAL_CHECKLIST = [
  {
    label: "RBAC activo",
    detail: "RBAC_ENFORCE debe estar en true y RBAC_LOG_ONLY en false.",
  },
  {
    label: "Playwright estable",
    detail: "Chromium debe resolver desde node_modules/.local-browsers en Render.",
  },
  {
    label: "Feedback técnico",
    detail: "El botón Reportar problema debe enviar contexto de navegador/ruta.",
  },
  {
    label: "Rate limiting",
    detail: "Demo requests y feedback deben responder 429 al exceder límites.",
  },
  {
    label: "Cola PDF protegida",
    detail: "La cola debe mostrar pendientes/corriendo y rechazar saturación con 503.",
  },
  {
    label: "Runbook de incidentes",
    detail: "Usar INCIDENT_RESPONSE_RUNBOOK.md para P0/P1/P2.",
  },
] as const;

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
}

function settledValue<T, F>(
  result: PromiseSettledResult<T>,
  fallback: F
): T | F {
  return result.status === "fulfilled" ? result.value : fallback;
}

export default function PlatformAdminPage() {
  const router = useRouter();
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [orgs, setOrgs] = useState<AdminOrg[]>([]);
  const [stripeFailures, setStripeFailures] = useState<StripeFailureRow[]>([]);
  const [systemErrors, setSystemErrors] = useState<SystemErrorRow[]>([]);
  const [revenueRisk, setRevenueRisk] = useState<RevenueRiskRow[]>([]);
  const [mrr, setMrr] = useState<MrrResponse | null>(null);
  const [churn, setChurn] = useState<ChurnResponse | null>(null);
  const [conversion, setConversion] = useState<ConversionResponse | null>(null);
  const [usageRisk, setUsageRisk] = useState<UsageRiskUsageRow[]>([]);
  const [automationActivity, setAutomationActivity] = useState<
    AutomationActivityRow[]
  >([]);
  const [conversionSignals, setConversionSignals] = useState<
    ConversionSignalRow[]
  >([]);
  const [priorities, setPriorities] = useState<AdminPriorityRow[]>([]);
  const [operations, setOperations] = useState<AdminOperations | null>(null);
  const [operationsDays, setOperationsDays] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [partialError, setPartialError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    async function load() {
      setLoading(true);
      setError(null);
      setPartialError(null);
      try {
        const results = await Promise.allSettled([
          apiClient.get<AdminOperations>(`/admin/operations?days=${operationsDays}`),
          apiClient.get<AdminMetrics>("/admin/metrics"),
          apiClient.get<AdminOrg[]>("/admin/organizations"),
          apiClient.get<StripeFailureRow[]>("/admin/stripe-failures"),
          apiClient.get<SystemErrorRow[]>("/admin/errors"),
          apiClient.get<RevenueRiskRow[]>("/admin/revenue-risk"),
          apiClient.get<MrrResponse>("/admin/mrr"),
          apiClient.get<ChurnResponse>("/admin/churn"),
          apiClient.get<ConversionResponse>("/admin/conversion"),
          apiClient.get<UsageRiskUsageRow[]>("/admin/usage-risk"),
          apiClient.get<AutomationActivityRow[]>("/admin/automation-activity"),
          apiClient.get<ConversionSignalRow[]>("/admin/conversion-signals"),
          apiClient.get<AdminPriorityRow[]>("/admin/priorities"),
        ] as const);
        if (cancel) return;

        const denied = results.find((r) => {
          if (r.status !== "rejected") return false;
          const status = (r.reason as { status?: number })?.status;
          return status === 403 || status === 401;
        });
        if (denied) {
          router.replace("/");
          return;
        }

        const failedCount = results.filter((r) => r.status === "rejected").length;
        if (failedCount > 0) {
          setPartialError(
            `${failedCount} módulo(s) del panel no cargaron; el resto sigue disponible.`
          );
        }

        const [
          ops,
          m,
          list,
          sf,
          se,
          rr,
          mrrD,
          ch,
          conv,
          ur,
          auto,
          cSig,
          pri,
        ] = results;

        setOperations(settledValue(ops, null));
        setMetrics(
          settledValue(m, {
            totalOrganizations: 0,
            activeSubscriptions: 0,
            pastDueSubscriptions: 0,
            trialOrganizations: 0,
          })
        );
        setOrgs(settledValue(list, []));
        setStripeFailures(settledValue(sf, []));
        setSystemErrors(settledValue(se, []));
        setRevenueRisk(settledValue(rr, []));
        setMrr(settledValue(mrrD, null));
        setChurn(settledValue(ch, null));
        setConversion(settledValue(conv, null));
        setUsageRisk(settledValue(ur, []));
        setAutomationActivity(settledValue(auto, []));
        setConversionSignals(settledValue(cSig, []));
        setPriorities(settledValue(pri, []));
      } catch (e: unknown) {
        if (cancel) return;
        const status = (e as { status?: number })?.status;
        if (status === 403 || status === 401) {
          router.replace("/");
          return;
        }
        setError(e instanceof Error ? e.message : "Error al cargar el panel");
      } finally {
        if (!cancel) setLoading(false);
      }
    }
    void load();
    return () => {
      cancel = true;
    };
  }, [router, operationsDays, refreshKey]);

  if (loading) {
    return <p style={{ padding: 16 }}>Cargando…</p>;
  }
  if (error) {
    return <p style={{ padding: 16, color: "#b91c1c" }}>{error}</p>;
  }
  if (!metrics) {
    return null;
  }

  const money = (n: number) =>
    n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

  return (
    <div style={{ padding: 24, maxWidth: 960, margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 24,
        }}
      >
        <h1 style={{ fontSize: "1.5rem", margin: 0 }}>
          Panel admin (plataforma)
        </h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select
            value={operationsDays}
            onChange={(event) => setOperationsDays(Number(event.target.value))}
            style={{
              border: "1px solid #0f766e",
              borderRadius: 8,
              padding: "8px 10px",
              color: "#0f766e",
              backgroundColor: "#fff",
              fontWeight: 600,
            }}
          >
            <option value={1}>24 horas</option>
            <option value={7}>7 días</option>
            <option value={30}>30 días</option>
          </select>
          <button
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            style={{
              border: "1px solid #0f766e",
              borderRadius: 8,
              padding: "8px 12px",
              color: "#0f766e",
              backgroundColor: "#fff",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Actualizar
          </button>
        </div>
      </div>

      {partialError && (
        <div
          style={{
            marginBottom: 20,
            padding: 12,
            borderRadius: 8,
            border: "1px solid #f59e0b",
            backgroundColor: "#fffbeb",
            color: "#92400e",
          }}
        >
          {partialError}
        </div>
      )}

      {operations && (
        <section
          style={{
            marginBottom: 28,
            padding: 16,
            borderRadius: 8,
            border: "1px solid #0f766e",
            backgroundColor: "#f0fdfa",
          }}
        >
          <h2 style={{ fontSize: "1.1rem", marginBottom: 8, color: "#0f766e" }}>
            Operación crítica
          </h2>
          <p style={{ fontSize: "0.85rem", color: "#115e59", marginBottom: 12 }}>
            Vista rápida de feedback, leads, PDFs de nómina y cola en memoria.
            Ventana: {operations.windowDays} día(s). Actualizado:{" "}
            {formatDate(operations.generatedAt)}
          </p>

          <ul
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: 12,
              listStyle: "none",
              padding: 0,
              margin: "0 0 16px",
            }}
          >
            <li style={{ padding: 12, borderRadius: 8, backgroundColor: "#ccfbf1" }}>
              <strong>{operations.feedback.windowCount}</strong>
              <br />
              feedback
            </li>
            <li style={{ padding: 12, borderRadius: 8, backgroundColor: "#ccfbf1" }}>
              <strong>{operations.demoRequests.windowCount}</strong>
              <br />
              demos
            </li>
            <li style={{ padding: 12, borderRadius: 8, backgroundColor: "#ccfbf1" }}>
              <strong>{operations.payrollPdf.avgTotalMs} ms</strong>
              <br />
              promedio PDF
            </li>
            <li style={{ padding: 12, borderRadius: 8, backgroundColor: "#ccfbf1" }}>
              <strong>
                {operations.queue.running}/{operations.queue.concurrency}
              </strong>
              <br />
              cola corriendo
            </li>
            <li style={{ padding: 12, borderRadius: 8, backgroundColor: "#ccfbf1" }}>
              <strong>
                {operations.queue.pending}/{operations.queue.maxPending}
              </strong>
              <br />
              cola pendiente
            </li>
          </ul>

          <div style={{ overflowX: "auto", marginBottom: 16 }}>
            <h3 style={{ fontSize: "0.95rem", marginBottom: 8 }}>
              Últimos feedbacks técnicos
            </h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid #99f6e4" }}>
                  <th style={{ padding: "6px 4px" }}>Mensaje</th>
                  <th style={{ padding: "6px 4px" }}>Ruta</th>
                  <th style={{ padding: "6px 4px" }}>Contexto</th>
                  <th style={{ padding: "6px 4px" }}>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {operations.feedback.recent.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: 8, color: "#115e59" }}>
                      Sin feedback reciente
                    </td>
                  </tr>
                )}
                {operations.feedback.recent.map((row) => (
                  <tr key={row.id} style={{ borderBottom: "1px solid #ccfbf1" }}>
                    <td style={{ padding: "6px 4px", maxWidth: 300 }}>
                      <div>{row.message}</div>
                      {row.technicalContextPreview && (
                        <details style={{ marginTop: 6 }}>
                          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                            Ver contexto técnico
                          </summary>
                          <pre
                            style={{
                              whiteSpace: "pre-wrap",
                              wordBreak: "break-word",
                              marginTop: 6,
                              padding: 8,
                              borderRadius: 6,
                              backgroundColor: "#ecfeff",
                              color: "#164e63",
                              maxHeight: 240,
                              overflow: "auto",
                            }}
                          >
                            {row.technicalContextPreview}
                          </pre>
                        </details>
                      )}
                    </td>
                    <td style={{ padding: "6px 4px" }}>{row.currentRoute}</td>
                    <td style={{ padding: "6px 4px" }}>
                      {row.hasTechnicalContext ? "sí" : "no"}
                    </td>
                    <td style={{ padding: "6px 4px" }}>{formatDate(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ overflowX: "auto", marginBottom: 16 }}>
            <h3 style={{ fontSize: "0.95rem", marginBottom: 8 }}>
              Últimos demo requests
            </h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid #99f6e4" }}>
                  <th style={{ padding: "6px 4px" }}>Nombre</th>
                  <th style={{ padding: "6px 4px" }}>Email</th>
                  <th style={{ padding: "6px 4px" }}>Tel.</th>
                  <th style={{ padding: "6px 4px" }}>Mensaje</th>
                  <th style={{ padding: "6px 4px" }}>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {operations.demoRequests.recent.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ padding: 8, color: "#115e59" }}>
                      Sin solicitudes recientes
                    </td>
                  </tr>
                )}
                {operations.demoRequests.recent.map((row) => (
                  <tr key={row.id} style={{ borderBottom: "1px solid #ccfbf1" }}>
                    <td style={{ padding: "6px 4px" }}>{row.name}</td>
                    <td style={{ padding: "6px 4px" }}>{row.email}</td>
                    <td style={{ padding: "6px 4px" }}>{row.hasPhone ? "sí" : "no"}</td>
                    <td style={{ padding: "6px 4px" }}>
                      {row.hasMessage ? "sí" : "no"}
                    </td>
                    <td style={{ padding: "6px 4px" }}>{formatDate(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ overflowX: "auto", marginBottom: 16 }}>
            <h3 style={{ fontSize: "0.95rem", marginBottom: 8 }}>
              Últimas métricas PDF de nómina
            </h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid #99f6e4" }}>
                  <th style={{ padding: "6px 4px" }}>Payroll</th>
                  <th style={{ padding: "6px 4px" }}>Trab.</th>
                  <th style={{ padding: "6px 4px" }}>Total ms</th>
                  <th style={{ padding: "6px 4px" }}>Fecha</th>
                </tr>
              </thead>
              <tbody>
                {operations.payrollPdf.recent.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: 8, color: "#115e59" }}>
                      Sin métricas PDF todavía
                    </td>
                  </tr>
                )}
                {operations.payrollPdf.recent.slice(0, 8).map((row) => (
                  <tr key={row.id} style={{ borderBottom: "1px solid #ccfbf1" }}>
                    <td style={{ padding: "6px 4px" }}>
                      <code>{row.payrollId.slice(0, 8)}</code>
                    </td>
                    <td style={{ padding: "6px 4px" }}>{row.employeesCount}</td>
                    <td style={{ padding: "6px 4px" }}>{row.totalTimeMs}</td>
                    <td style={{ padding: "6px 4px" }}>{formatDate(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <details>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>
              Configuración operativa
            </summary>
            <ul style={{ marginTop: 8, fontSize: "0.85rem", color: "#115e59" }}>
              {Object.entries(operations.readiness).map(([key, value]) => (
                <li key={key}>
                  <code>{key}</code>: {value ?? "—"}
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}

      <section
        style={{
          marginBottom: 28,
          padding: 16,
          borderRadius: 8,
          border: "1px solid #64748b",
          backgroundColor: "#f8fafc",
        }}
      >
        <h2 style={{ fontSize: "1.1rem", marginBottom: 8, color: "#334155" }}>
          Checklist operativo P0/P1
        </h2>
        <p style={{ fontSize: "0.85rem", color: "#475569", marginBottom: 12 }}>
          Guía visual rápida. La validación completa sigue en{" "}
          <code>docs/P0_DEPLOY_CHECKLIST.md</code> y{" "}
          <code>docs/INCIDENT_RESPONSE_RUNBOOK.md</code>.
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 10,
          }}
        >
          {OPERATIONAL_CHECKLIST.map((item) => (
            <div
              key={item.label}
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                backgroundColor: "#fff",
              }}
            >
              <div style={{ fontWeight: 700, color: "#0f172a", marginBottom: 4 }}>
                {item.label}
              </div>
              <div style={{ color: "#475569", fontSize: "0.85rem" }}>
                {item.detail}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section
        style={{
          marginBottom: 28,
          padding: 16,
          borderRadius: 8,
          border: "1px solid #2563eb",
          backgroundColor: "#eff6ff",
        }}
      >
        <h2 style={{ fontSize: "1.1rem", marginBottom: 8, color: "#1d4ed8" }}>
          Prioridades hoy
        </h2>
        <p style={{ fontSize: "0.85rem", color: "#1e3a8a", marginBottom: 10 }}>
          Top 10 organizaciones por puntuación (uso, facturación, trial). Ajusta
          pesos en el backend:{" "}
          <code style={{ fontSize: "0.8rem" }}>PRIORITY_WEIGHTS</code>
        </p>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.85rem",
            }}
          >
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #93c5fd" }}>
                <th style={{ padding: "6px 4px" }}>Organización</th>
                <th style={{ padding: "6px 4px" }}>Puntuación</th>
                <th style={{ padding: "6px 4px" }}>Motivo</th>
                <th style={{ padding: "6px 4px" }}>Acción sugerida</th>
              </tr>
            </thead>
            <tbody>
              {priorities.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: 8, color: "#1e3a8a" }}>
                    Ninguna
                  </td>
                </tr>
              )}
              {priorities.map((row) => (
                <tr
                  key={row.id}
                  style={{ borderBottom: "1px solid #bfdbfe", color: "#1e3a8a" }}
                >
                  <td style={{ padding: "6px 4px", fontWeight: 600 }}>{row.name}</td>
                  <td style={{ padding: "6px 4px" }}>{row.score}</td>
                  <td style={{ padding: "6px 4px", maxWidth: 360 }}>
                    {row.reason}
                  </td>
                  <td style={{ padding: "6px 4px" }}>{row.recommendedAction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {mrr && (
        <section
          style={{
            marginBottom: 20,
            padding: 16,
            borderRadius: 8,
            border: "1px solid #16a34a",
            backgroundColor: "#f0fdf4",
          }}
        >
          <h2 style={{ fontSize: "1.1rem", marginBottom: 8, color: "#15803d" }}>
            MRR (MXN)
          </h2>
          <p style={{ fontSize: "1.25rem", fontWeight: 700, color: "#166534" }}>
            {money(mrr.mrr)} / mes
          </p>
          <p style={{ fontSize: "0.9rem", color: "#14532d" }}>
            Suscripciones activas: {mrr.activeSubscriptions}
          </p>
        </section>
      )}

      {churn && (
        <section
          style={{
            marginBottom: 20,
            padding: 16,
            borderRadius: 8,
            border: "1px solid #dc2626",
            backgroundColor: "#fef2f2",
          }}
        >
          <h2 style={{ fontSize: "1.1rem", marginBottom: 8, color: "#b91c1c" }}>
            Churn
          </h2>
          <p style={{ fontSize: "1.25rem", fontWeight: 700, color: "#991b1b" }}>
            {churn.churnCount} org(s) — estados: cancelado, impago, vencido
          </p>
        </section>
      )}

      {conversion && (
        <section style={{ marginBottom: 20, padding: 4 }}>
          <h2 style={{ fontSize: "1.1rem", marginBottom: 12 }}>
            Embudo (conversión)
          </h2>
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
              gap: 10,
            }}
          >
            <li>
              <strong>Total orgs</strong>
              <br />
              {conversion.total}
            </li>
            <li>
              <strong>Con pago (activo)</strong>
              <br />
              {conversion.paying}
            </li>
            <li>
              <strong>En trial (trialEndsAt)</strong>
              <br />
              {conversion.trial}
            </li>
          </ul>
        </section>
      )}

      <section
        style={{
          marginBottom: 32,
          padding: 16,
          borderRadius: 8,
          border: "1px solid #ea580c",
          backgroundColor: "#fff7ed",
        }}
      >
        <h2 style={{ fontSize: "1.1rem", marginBottom: 8, color: "#c2410c" }}>
          Uso sin pago (riesgo) ⚠️
        </h2>
        <p style={{ fontSize: "0.85rem", color: "#7c2d12", marginBottom: 10 }}>
          Orgs con suscripción no activa y actividad (proyectos o nóminas)
        </p>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.85rem",
            }}
          >
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #fdba74" }}>
                <th style={{ padding: "6px 4px" }}>Organización</th>
                <th style={{ padding: "6px 4px" }}>Proyectos</th>
                <th style={{ padding: "6px 4px" }}>Nóminas</th>
                <th style={{ padding: "6px 4px" }}>Estado sub.</th>
              </tr>
            </thead>
            <tbody>
              {usageRisk.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: 8, color: "#7c2d12" }}>
                    Ninguna
                  </td>
                </tr>
              )}
              {usageRisk.map((r) => (
                <tr
                  key={r.id}
                  style={{ borderBottom: "1px solid #ffedd5", color: "#9a3412" }}
                >
                  <td style={{ padding: "6px 4px" }}>{r.name}</td>
                  <td style={{ padding: "6px 4px" }}>{r.projectCount}</td>
                  <td style={{ padding: "6px 4px" }}>{r.payrollCount}</td>
                  <td style={{ padding: "6px 4px" }}>
                    {r.subscriptionStatus ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: 12 }}>Métricas</h2>
        <ul
          style={{
            listStyle: "none",
            padding: 0,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
            gap: 12,
          }}
        >
          <li>
            <strong>Total orgs</strong>
            <br />
            {metrics.totalOrganizations}
          </li>
          <li>
            <strong>Subs activas</strong>
            <br />
            {metrics.activeSubscriptions}
          </li>
          <li>
            <strong>Past due</strong>
            <br />
            {metrics.pastDueSubscriptions}
          </li>
          <li>
            <strong>Trials (trialEndsAt)</strong>
            <br />
            {metrics.trialOrganizations}
          </li>
        </ul>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: 12 }}>
          Fallos Stripe (invoice.payment_failed)
        </h2>
        <p style={{ fontSize: "0.85rem", color: "#555", marginBottom: 8 }}>
          Últimos 20 eventos registrados
        </p>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {stripeFailures.length === 0 && (
            <li style={{ color: "#666" }}>Ninguno</li>
          )}
          {stripeFailures.map((r, i) => (
            <li
              key={`${r.receivedAt}-${i}`}
              style={{ padding: "6px 0", borderBottom: "1px solid #eee" }}
            >
              <span style={{ color: "#444" }}>{formatDate(r.receivedAt)}</span>
              {" · "}
              <code style={{ fontSize: "0.85rem" }}>{r.eventType}</code>
            </li>
          ))}
        </ul>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: 12 }}>Incidencias (user_feedback)</h2>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.85rem",
            }}
          >
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th style={{ padding: "6px 4px" }}>Mensaje</th>
                <th style={{ padding: "6px 4px" }}>Ruta</th>
                <th style={{ padding: "6px 4px" }}>Usuario</th>
                <th style={{ padding: "6px 4px" }}>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {systemErrors.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: 8, color: "#666" }}>
                    Ninguna
                  </td>
                </tr>
              )}
              {systemErrors.map((r) => (
                <tr key={r.id} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "6px 4px", maxWidth: 280 }}>
                    {r.message.length > 160
                      ? `${r.message.slice(0, 160)}…`
                      : r.message}
                  </td>
                  <td style={{ padding: "6px 4px", wordBreak: "break-all" }}>
                    {r.current_route}
                  </td>
                  <td style={{ padding: "6px 4px" }}>{r.user_email ?? "—"}</td>
                  <td style={{ padding: "6px 4px" }}>{formatDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: 12 }}>Riesgo de ingresos</h2>
        <p style={{ fontSize: "0.85rem", color: "#555", marginBottom: 8 }}>
          Orgs con suscripción Stripe y estado distinto de activo / en prueba Stripe (hasta 20)
        </p>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.9rem",
            }}
          >
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th style={{ padding: "8px 4px" }}>Organización</th>
                <th style={{ padding: "8px 4px" }}>Estado</th>
                <th style={{ padding: "8px 4px" }}>Fin período</th>
              </tr>
            </thead>
            <tbody>
              {revenueRisk.length === 0 && (
                <tr>
                  <td colSpan={3} style={{ padding: 8, color: "#666" }}>
                    Ninguna
                  </td>
                </tr>
              )}
              {revenueRisk.map((o) => {
                const notActive = o.subscriptionStatus !== "active";
                return (
                  <tr
                    key={o.id}
                    style={{
                      borderBottom: "1px solid #eee",
                      backgroundColor: notActive ? "#fff5f5" : undefined,
                    }}
                  >
                    <td style={{ padding: "8px 4px" }}>{o.name}</td>
                    <td
                      style={{
                        padding: "8px 4px",
                        color: notActive ? "#b91c1c" : "inherit",
                        fontWeight: notActive ? 600 : 400,
                      }}
                    >
                      {o.subscriptionStatus ?? "—"}
                    </td>
                    <td style={{ padding: "8px 4px" }}>
                      {formatDate(o.currentPeriodEnd)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: 12 }}>
          Conversion signals
        </h2>
        <p style={{ fontSize: "0.85rem", color: "#555", marginBottom: 8 }}>
          Último tipo de automatización por org (p. ej. señales Meta Pixel)
        </p>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.85rem",
            }}
          >
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th style={{ padding: "6px 4px" }}>Organización</th>
                <th style={{ padding: "6px 4px" }}>Última automatización</th>
              </tr>
            </thead>
            <tbody>
              {conversionSignals.length === 0 && (
                <tr>
                  <td colSpan={2} style={{ padding: 8, color: "#666" }}>
                    Ninguna
                  </td>
                </tr>
              )}
              {conversionSignals.map((row) => (
                <tr
                  key={row.organizationId}
                  style={{ borderBottom: "1px solid #eee" }}
                >
                  <td style={{ padding: "6px 4px" }}>{row.organizationName}</td>
                  <td style={{ padding: "6px 4px" }}>
                    <code>{row.lastAutomationType}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: 12 }}>
          Actividad de automatización
        </h2>
        <p style={{ fontSize: "0.85rem", color: "#555", marginBottom: 8 }}>
          Últimos 100 eventos (upgrade, urgency, recovery, engagement)
        </p>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.85rem",
            }}
          >
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th style={{ padding: "6px 4px" }}>Organización</th>
                <th style={{ padding: "6px 4px" }}>Acción</th>
                <th style={{ padding: "6px 4px" }}>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {automationActivity.length === 0 && (
                <tr>
                  <td colSpan={3} style={{ padding: 8, color: "#666" }}>
                    Ninguno
                  </td>
                </tr>
              )}
              {automationActivity.map((row) => (
                <tr key={row.id} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "6px 4px" }}>{row.organizationName}</td>
                  <td style={{ padding: "6px 4px" }}>
                    <code>{row.action}</code>
                  </td>
                  <td style={{ padding: "6px 4px" }}>{formatDate(row.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 style={{ fontSize: "1.1rem", marginBottom: 12 }}>Organizaciones</h2>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.9rem",
            }}
          >
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #ccc" }}>
                <th style={{ padding: "8px 4px" }}>Nombre</th>
                <th style={{ padding: "8px 4px" }}>Plan</th>
                <th style={{ padding: "8px 4px" }}>Estado</th>
                <th style={{ padding: "8px 4px" }}>Fin trial</th>
                <th style={{ padding: "8px 4px" }}>Creada</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => (
                <tr key={o.id} style={{ borderBottom: "1px solid #eee" }}>
                  <td style={{ padding: "8px 4px" }}>{o.name}</td>
                  <td style={{ padding: "8px 4px" }}>{o.planType}</td>
                  <td style={{ padding: "8px 4px" }}>
                    {o.subscriptionStatus ?? "—"}
                  </td>
                  <td style={{ padding: "8px 4px" }}>{formatDate(o.trialEndsAt)}</td>
                  <td style={{ padding: "8px 4px" }}>{formatDate(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
