"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquareWarning, X } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useUserRole } from "@/hooks/useUserRole";

type ClientErrorSnapshot = {
  message: string;
  source?: string;
  stack?: string;
  at: string;
};

function normalizeErrorSnapshot(error: unknown): Pick<ClientErrorSnapshot, "message" | "stack"> {
  if (error instanceof Error) {
    return {
      message: error.message,
      stack: error.stack,
    };
  }
  if (typeof error === "string") {
    return { message: error };
  }
  try {
    return { message: JSON.stringify(error) };
  } catch {
    return { message: String(error) };
  }
}

function collectFeedbackContext(params: {
  pathname: string;
  organizationId: string | null;
  role: string | null;
  userId?: string | null;
  userEmail?: string | null;
  lastClientError: ClientErrorSnapshot | null;
}): string {
  const nav =
    typeof navigator !== "undefined"
      ? {
          userAgent: navigator.userAgent,
          language: navigator.language,
          online: navigator.onLine,
        }
      : null;
  const screenInfo =
    typeof window !== "undefined"
      ? {
          url: window.location.href,
          referrer: document.referrer || null,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          devicePixelRatio: window.devicePixelRatio,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }
      : null;

  return JSON.stringify(
    {
      collectedAt: new Date().toISOString(),
      route: params.pathname,
      organizationId: params.organizationId,
      role: params.role,
      userId: params.userId ?? null,
      userEmail: params.userEmail ?? null,
      browser: nav,
      page: screenInfo,
      lastClientError: params.lastClientError,
    },
    null,
    2
  );
}

/**
 * Botón flotante para reportar problemas; envía POST /feedback con mensaje y ruta actual.
 */
export function ReportProblemFab() {
  const pathname = usePathname() ?? "/";
  const { organizationId, role, user } = useUserRole();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [lastClientError, setLastClientError] = useState<ClientErrorSnapshot | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setError(null);
    if (!sending) {
      setMessage("");
      setSent(false);
    }
  }, [sending]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const normalized = normalizeErrorSnapshot(event.error ?? event.message);
      setLastClientError({
        ...normalized,
        source: [event.filename, event.lineno, event.colno].filter(Boolean).join(":") || undefined,
        at: new Date().toISOString(),
      });
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const normalized = normalizeErrorSnapshot(event.reason);
      setLastClientError({
        ...normalized,
        source: "unhandledrejection",
        at: new Date().toISOString(),
      });
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || sending) return;
    setError(null);
    setSending(true);
    try {
      const technicalContext = collectFeedbackContext({
        pathname,
        organizationId,
        role,
        userId: user?.id ?? null,
        userEmail: user?.email ?? null,
        lastClientError,
      });
      await apiClient.post<{ ok: boolean }>("/feedback", {
        message: trimmed,
        currentRoute: pathname,
        technicalContext,
      });
      setSent(true);
      setMessage("");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "No se pudo enviar el reporte.";
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setSent(false);
          setError(null);
        }}
        className="fixed bottom-24 right-4 z-40 flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-tuvia-dark shadow-lg transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-tuvia-primary focus:ring-offset-2"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <MessageSquareWarning className="h-5 w-5 shrink-0 text-tuvia-primary" aria-hidden />
        Reportar problema
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-problem-title"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            aria-label="Cerrar"
            onClick={close}
          />
          <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={close}
              className="absolute right-3 top-3 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Cerrar"
            >
              <X className="h-5 w-5" />
            </button>
            <h2
              id="report-problem-title"
              className="pr-10 text-lg font-semibold text-tuvia-dark"
            >
              Reportar problema
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Describe qué ocurrió. Incluiremos automáticamente la pantalla, tu navegador y el último error detectado (
              <span className="font-mono text-xs text-slate-800">{pathname}</span>
              ).
            </p>

            {sent ? (
              <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-900">
                Gracias. Hemos recibido tu mensaje.
              </p>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <label htmlFor="report-problem-message" className="sr-only">
                  Descripción del problema
                </label>
                <textarea
                  id="report-problem-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={5}
                  maxLength={8000}
                  required
                  placeholder="Ej.: No puedo guardar la nómina…"
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-tuvia-dark placeholder:text-slate-400 focus:border-tuvia-primary focus:outline-none focus:ring-2 focus:ring-tuvia-primary/30"
                />
                {error && (
                  <p className="text-sm text-red-600" role="alert">
                    {error}
                  </p>
                )}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={close}
                    className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <PrimaryButton type="submit" disabled={sending || !message.trim()}>
                    {sending ? "Enviando…" : "Enviar"}
                  </PrimaryButton>
                </div>
              </form>
            )}

            {sent && (
              <div className="mt-4 flex justify-end">
                <PrimaryButton type="button" onClick={close}>
                  Cerrar
                </PrimaryButton>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
