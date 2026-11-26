"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { X, Download, Printer, ExternalLink, History } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { useUserRole } from "@/hooks/useUserRole";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";

type Props = {
  payrollId?: string;
  title?: string;
  onClose: () => void;
  /** When provided, use this blob instead of fetching from payrollId */
  pdfBlob?: Blob | null;
  downloadFilename?: string;
};

type ReceiptHistoryEntry = {
  id: string;
  payrollId: string;
  payrollItemId: string;
  workerId: string;
  workerName: string | null;
  pdfPath: string;
  createdAt: string;
};

export function PdfPreviewModal({
  payrollId,
  title = "Recibos de nómina",
  onClose,
  pdfBlob: initialBlob,
  downloadFilename,
}: Props) {
  const { organizationId } = useUserRole();
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialBlob);
  const [error, setError] = useState<string | null>(null);

  const [history, setHistory] = useState<ReceiptHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const handleClose = useCallback(onClose, [onClose]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleClose]);

  useEffect(() => {
    if (!payrollId || !organizationId) {
      setHistory([]);
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(null);
    apiClient
      .get<{ receipts: ReceiptHistoryEntry[] }>(
        `/payroll/${payrollId}/receipts/history`,
        getApiOptions(organizationId)
      )
      .then((data) => {
        if (!cancelled) setHistory(data.receipts ?? []);
      })
      .catch((e) => {
        if (!cancelled) {
          setHistoryError(
            e instanceof Error ? e.message : "No se pudo cargar el historial"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [payrollId, organizationId, initialBlob]);

  useEffect(() => {
    if (initialBlob) {
      const url = URL.createObjectURL(initialBlob);
      setBlobUrl(url);
      setLoading(false);
      setError(null);
      return () => URL.revokeObjectURL(url);
    }
    if (!payrollId || !organizationId) {
      setLoading(false);
      return;
    }
    let url: string | null = null;
    let cancelled = false;

    async function load() {
      try {
        const res = await apiClient.raw(
          `/payroll/${payrollId}/receipts`,
          { method: "GET" },
          getApiOptions(organizationId)
        );
        if (!res.ok) throw new Error(`Error ${res.status}`);
        const blob = await res.blob();
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setBlobUrl(url);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Error al cargar el PDF");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [payrollId, organizationId, initialBlob]);

  const handleDownload = () => {
    if (!blobUrl) return;
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = downloadFilename ?? `recibos_nomina_${payrollId ?? "export"}.pdf`;
    a.click();
  };

  const handlePrint = () => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.print();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-title"
      onClick={handleClose}
    >
      <div
        className="rounded-xl border border-slate-200 bg-white shadow-lg w-full max-w-4xl mx-4 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-tuvia-light px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 id="pdf-preview-title" className="font-semibold text-tuvia-dark">
            {title}
          </h2>
          <div className="flex items-center gap-2">
            {blobUrl && (
              <>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="w-4 h-4" />
                  Descargar
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="w-4 h-4" />
                  Imprimir
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <X className="w-4 h-4" />
              Cerrar
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 bg-tuvia-light overflow-y-auto">
          <div className="p-6 space-y-4">
            {payrollId && (
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-tuvia-dark mb-2">
                  <History className="w-4 h-4 text-tuvia-primary" />
                  Historial de recibos guardados
                </div>
                <p className="text-xs text-slate-600 mb-3">
                  Cada generación queda registrada con su PDF en la nube para
                  trazabilidad y respaldo legal.
                </p>
                {historyLoading && (
                  <p className="text-sm text-slate-500">Cargando historial…</p>
                )}
                {historyError && (
                  <p className="text-sm text-amber-700">{historyError}</p>
                )}
                {!historyLoading && !historyError && history.length === 0 && (
                  <p className="text-sm text-slate-500">
                    Aún no hay recibos archivados para esta nómina. Al generar
                    recibos, aparecerán aquí.
                  </p>
                )}
                {!historyLoading && history.length > 0 && (
                  <ul className="divide-y divide-slate-100 max-h-40 overflow-y-auto text-sm">
                    {history.map((r) => (
                      <li
                        key={r.id}
                        className="py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-tuvia-dark truncate block">
                            {r.workerName ?? "Trabajador"}
                          </span>
                          <span className="text-xs text-slate-500">
                            {new Date(r.createdAt).toLocaleString("es-MX", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </span>
                        </div>
                        <SecureStoragePdfLink
                          href={r.pdfPath}
                          organizationId={organizationId}
                          className="inline-flex items-center gap-1 shrink-0 text-tuvia-primary font-medium hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Descargar
                        </SecureStoragePdfLink>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {loading && (
              <div className="flex items-center justify-center h-64 text-tuvia-dark/60">
                Cargando PDF…
              </div>
            )}
            {error && (
              <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                {error}
              </div>
            )}
            {blobUrl && !error && (
              <iframe
                ref={iframeRef}
                src={blobUrl}
                title={title}
                className="w-full h-[60vh] rounded-lg border border-slate-200 bg-white"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
