"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
} from "react";
import { AlertCircle, CheckCircle, Info, X } from "lucide-react";

type ToastVariant = "error" | "success" | "info";

export type ShowToastInput = {
  variant: ToastVariant;
  title: string;
  description?: string;
  /** p. ej. tras rollback de una mutación optimista */
  wasRollback?: boolean;
};

type ToastState = ShowToastInput & { id: number };

const DEFAULT_DURATION: Record<ToastVariant, number> = {
  error: 7000,
  success: 4000,
  info: 5000,
};

type ToastContextValue = {
  showToast: (input: ShowToastInput) => void;
  dismiss: () => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastSurface({
  toast,
  onDismiss,
  titleId,
}: {
  toast: ToastState;
  onDismiss: () => void;
  titleId: string;
}) {
  const descId = useId();
  const isError = toast.variant === "error";
  const Icon = toast.variant === "success" ? CheckCircle : toast.variant === "info" ? Info : AlertCircle;
  return (
    <div
      role="alert"
      aria-labelledby={titleId}
      aria-describedby={toast.description || toast.wasRollback ? descId : undefined}
      className={[
        "pointer-events-auto max-w-sm rounded-xl border p-3 shadow-lg transition-opacity duration-200",
        isError
          ? "border-red-200 bg-red-50 text-red-900"
          : toast.variant === "success"
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-slate-200 bg-white text-slate-800",
      ].join(" ")}
    >
      <div className="flex gap-2">
        <Icon
          className={[
            "h-5 w-5 shrink-0 mt-0.5",
            isError ? "text-red-600" : toast.variant === "success" ? "text-emerald-600" : "text-slate-500",
          ].join(" ")}
          aria-hidden
        />
        <div className="min-w-0 flex-1 text-sm">
          <p id={titleId} className="font-medium leading-snug">
            {toast.title}
          </p>
          {(toast.description || toast.wasRollback) && (
            <p id={descId} className="mt-1 text-xs opacity-90 leading-relaxed">
              {toast.description}
              {toast.wasRollback && (
                <span
                  className={toast.description ? "block mt-1 text-[11px] text-slate-600" : "text-[11px] text-slate-600"}
                >
                  La lista volvió a su estado anterior.
                </span>
              )}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded p-1 opacity-60 hover:opacity-100 -mr-0.5 -mt-0.5"
          aria-label="Cerrar aviso"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function AppToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const titleId = useId();

  const dismiss = useCallback(() => {
    setToast(null);
  }, []);

  const showToast = useCallback((input: ShowToastInput) => {
    setToast((prev) => ({
      id: (prev?.id ?? 0) + 1,
      ...input,
    }));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const ms = DEFAULT_DURATION[toast.variant];
    const t = setTimeout(dismiss, ms);
    return () => clearTimeout(t);
  }, [toast, dismiss]);

  const value: ToastContextValue = { showToast, dismiss };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[100] flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2 sm:bottom-6 sm:right-6"
        aria-live="assertive"
        aria-atomic="true"
      >
        {toast && (
          <div className="pointer-events-auto">
            <ToastSurface
              key={toast.id}
              toast={toast}
              onDismiss={dismiss}
              titleId={titleId}
            />
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useAppToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (ctx == null) {
    throw new Error("useAppToast debe usarse dentro de AppToastProvider");
  }
  return ctx;
}
