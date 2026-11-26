"use client";

import { FileText, Download, Eye, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";

const TYPE_LABELS: Record<string, string> = {
  precio_alzado: "Precio alzado",
  administracion: "Administración",
  remodelacion: "Remodelación",
  quick_contract: "Contrato rápido",
  obra_parcial: "Obra parcial",
  servicios_tecnicos: "Servicios técnicos",
  destajista: "Destajista",
  subcontratista: "Subcontratista",
  laboral_indefinido: "Laboral indefinido",
  laboral_determinado: "Laboral determinado",
  laboral_temporada: "Trabajo por temporada",
  laboral_capacitacion: "Contrato de capacitación",
  laboral_obra: "Trabajo por obra",
  laboral_prueba: "Contrato de prueba",
};

interface ContractCardProps {
  contractId: string;
  contractType: string;
  createdAt: string;
  onDownload?: () => void;
  onView?: () => void;
  /** Regenerar como contrato nuevo (no modifica el original) */
  onEdit?: () => void;
  downloading?: boolean;
  className?: string;
}

export function ContractCard({
  contractId,
  contractType,
  createdAt,
  onDownload,
  onView,
  onEdit,
  downloading,
  className,
}: ContractCardProps) {
  const dateStr = new Date(createdAt).toLocaleDateString("es-MX", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      className={cn(
        "rounded-lg bg-white p-6 shadow-sm hover:shadow-md transition-shadow",
        className
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2.5 rounded-lg bg-tuvia-primary/10 shrink-0">
            <FileText className="w-5 h-5 text-tuvia-primary" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-tuvia-dark truncate">{contractId}</p>
            <p className="text-sm text-tuvia-dark/60 mt-0.5">
              {TYPE_LABELS[contractType] ?? contractType}
            </p>
            <p className="text-xs text-tuvia-dark/50 mt-1">{dateStr}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-tuvia-primary hover:bg-tuvia-primary/10 transition-colors text-sm font-medium"
              title="Generar un nuevo contrato con datos editados; el original no cambia"
            >
              <Pencil className="w-4 h-4 shrink-0" />
              Editar
            </button>
          )}
          {onView && (
            <button
              type="button"
              onClick={onView}
              className="p-2 rounded-lg text-tuvia-dark/60 hover:bg-tuvia-light hover:text-tuvia-dark transition-colors"
              title="Ver"
            >
              <Eye className="w-4 h-4" />
            </button>
          )}
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              disabled={downloading}
              className="p-2 rounded-lg text-tuvia-secondary hover:bg-tuvia-secondary/10 transition-colors disabled:opacity-50"
              title="Descargar PDF"
            >
              <Download className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
