"use client";

import { useState, useRef, useEffect } from "react";
import { X, FileText, Download, Upload } from "lucide-react";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";
import { SecureStoragePdfLink } from "@/components/SecureStoragePdfLink";
import { getSignedFileUrl, isStoredFileUrl } from "@/lib/storagePdfUrl";

type WorkerDocument = {
  type: string;
  url: string | null;
};

type Props = {
  workerName: string;
  documents?: WorkerDocument[];
  workerId?: string;
  organizationId?: string | null;
  onDocumentUploaded?: () => void;
  canUpload?: boolean;
  onClose: () => void;
};

const DOC_LABELS: Record<string, string> = {
  ine: "INE",
  nss: "NSS",
  rfc: "Constancia fiscal",
};

function isPdfUrl(url: string): boolean {
  try {
    const path = new URL(url, "https://x").pathname.toLowerCase();
    return path.endsWith(".pdf") || path.includes(".pdf?");
  } catch {
    return false;
  }
}

function isImageUrl(url: string): boolean {
  try {
    const path = new URL(url, "https://x").pathname.toLowerCase();
    return /\.(jpg|jpeg|png|gif|webp)(\?|$)/.test(path);
  } catch {
    return false;
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(",") ? result.split(",")[1]! : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Vista previa incrustada: los archivos guardados necesitan URL firmada antes del `src`. */
function DocumentPreview({
  url,
  label,
  isImage,
  organizationId,
}: {
  url: string;
  label: string;
  isImage: boolean;
  organizationId?: string | null;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setError(null);
    if (!isStoredFileUrl(url)) {
      setSrc(url);
      return;
    }
    getSignedFileUrl(url, organizationId)
      .then((signed) => {
        if (!cancelled) setSrc(signed);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "No se pudo cargar");
      });
    return () => {
      cancelled = true;
    };
  }, [url, organizationId]);

  if (error) return <span className="text-sm text-red-600">{error}</span>;
  if (!src) return <span className="text-sm text-slate-500">Cargando…</span>;
  return isImage ? (
    <img
      src={src}
      alt={label}
      className="max-w-full max-h-[280px] object-contain rounded border border-slate-200"
    />
  ) : (
    <iframe src={src} title={label} className="w-full h-[280px] rounded border border-slate-200" />
  );
}

export function WorkerDocumentsModal({
  workerName,
  documents = [],
  workerId,
  organizationId,
  onDocumentUploaded,
  canUpload = false,
  onClose,
}: Props) {
  const docTypes = ["ine", "nss", "rfc"] as const;
  const [uploadingType, setUploadingType] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const getDoc = (key: string) =>
    documents.find((d) => d.type === key);

  const handleUpload = async (docType: string, file: File) => {
    if (!workerId || !organizationId || !onDocumentUploaded) return;
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("El archivo no debe superar 10 MB");
      return;
    }
    const validExt = /\.(pdf|jpg|jpeg|png|gif|webp)$/i.test(file.name);
    if (!validExt) {
      setUploadError("Formato no válido. Use PDF o imagen (JPG, PNG, GIF, WebP).");
      return;
    }
    setUploadingType(docType);
    setUploadError(null);
    try {
      const fileBase64 = await fileToBase64(file);
      await apiClient.post(
        `/workers/${workerId}/documents`,
        { documentType: docType, fileBase64 },
        getApiOptions(organizationId)
      );
      onDocumentUploaded();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Error al subir");
    } finally {
      setUploadingType(null);
    }
  };

  const handleFileChange = (docType: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleUpload(docType, file);
    e.target.value = "";
  };

  const showUpload = canUpload && workerId && organizationId && onDocumentUploaded;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="worker-docs-title"
      onClick={onClose}
    >
      <div
        className="rounded-xl border border-slate-200 bg-white shadow-lg w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-tuvia-light px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <h2 id="worker-docs-title" className="font-semibold text-tuvia-dark">
            Documentos — {workerName}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto space-y-6">
          {uploadError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {uploadError}
            </div>
          )}
          {docTypes.map((key) => {
            const doc = getDoc(key);
            const label = DOC_LABELS[key] ?? key;
            const url = doc?.url;
            const isPdf = url ? isPdfUrl(url) : false;
            const isImage = url ? isImageUrl(url) : false;
            const isUploading = uploadingType === key;

            return (
              <div
                key={key}
                className="rounded-lg border border-slate-200 bg-slate-50/50 overflow-hidden"
              >
                <div className="flex items-center justify-between px-4 py-2 bg-slate-100 border-b border-slate-200 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-tuvia-dark/60" />
                    <span className="font-medium text-tuvia-dark">{label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {url && (
                      <SecureStoragePdfLink
                        href={url}
                        organizationId={organizationId}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-tuvia-primary hover:underline"
                      >
                        <Download className="w-4 h-4" />
                        Descargar
                      </SecureStoragePdfLink>
                    )}
                    {showUpload && (
                      <>
                        <input
                          ref={(el) => { fileInputRefs.current[key] = el; }}
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,application/pdf,image/*"
                          onChange={(e) => handleFileChange(key, e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRefs.current[key]?.click()}
                          disabled={isUploading}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-tuvia-primary hover:underline disabled:opacity-50"
                        >
                          <Upload className="w-4 h-4" />
                          {isUploading ? "Subiendo…" : url ? "Cambiar" : "Subir"}
                        </button>
                      </>
                    )}
                    {!url && !showUpload && (
                      <span className="text-xs text-slate-500">Sin documento</span>
                    )}
                  </div>
                </div>
                {url ? (
                  <div className="p-3 bg-white min-h-[160px] flex items-center justify-center">
                    {isImage || isPdf ? (
                      <DocumentPreview
                        url={url}
                        label={label}
                        isImage={isImage}
                        organizationId={organizationId}
                      />
                    ) : (
                      <SecureStoragePdfLink
                        href={url}
                        organizationId={organizationId}
                        className="text-sm text-tuvia-primary hover:underline"
                      >
                        Abrir documento
                      </SecureStoragePdfLink>
                    )}
                  </div>
                ) : (
                  <div className="p-6 text-center">
                    {isUploading ? (
                      <span className="text-sm text-tuvia-dark/60">Subiendo documento…</span>
                    ) : (
                      <span className="text-sm text-slate-500">Sin documento</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
