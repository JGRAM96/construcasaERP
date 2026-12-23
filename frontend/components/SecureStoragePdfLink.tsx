"use client";

import { useState } from "react";
import { openStoragePdfInNewTab } from "@/lib/storagePdfUrl";

type Props = {
  href: string;
  organizationId?: string | null;
  className?: string;
  children: React.ReactNode;
};

/** Botón con aspecto de enlace a un archivo guardado: pide URL firmada antes de abrir. */
export function SecureStoragePdfLink({ href, organizationId, className, children }: Props) {
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async (e) => {
        e.stopPropagation();
        setBusy(true);
        try {
          await openStoragePdfInNewTab(href, organizationId);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Abriendo…" : children}
    </button>
  );
}
