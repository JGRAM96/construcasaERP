"use client";

import { useState } from "react";
import {
  resolveStorageDisplayUrl,
  isProbablySupabaseStoragePublicUrl,
} from "@/lib/storagePdfUrl";
import { apiClient } from "@/lib/apiClient";
import { getApiOptions } from "@/lib/apiOptions";

type Props = {
  href: string;
  organizationId?: string | null;
  className?: string;
  children: React.ReactNode;
};

/**
 * Enlace a PDF/objeto en Storage: solicita URL firmada al backend antes de abrir.
 */
export function SecureStoragePdfLink({
  href,
  organizationId,
  className,
  children,
}: Props) {
  const [busy, setBusy] = useState(false);

  return (
    <a
      href={href}
      className={className}
      target="_blank"
      rel="noopener noreferrer"
      onClick={async (e) => {
        if (!isProbablySupabaseStoragePublicUrl(href)) {
          return;
        }
        e.preventDefault();
        setBusy(true);
        try {
          const url = await resolveStorageDisplayUrl(href, {
            getSignedUrl: async (u) => {
              const data = await apiClient.post<{ signedUrl: string }>(
                "/storage/signed-url",
                { url: u },
                getApiOptions(organizationId ?? undefined)
              );
              return data.signedUrl;
            },
          });
          window.open(url, "_blank", "noopener,noreferrer");
        } catch (err) {
          console.error("[SecureStoragePdfLink]", err);
          window.open(href, "_blank", "noopener,noreferrer");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Abriendo…" : children}
    </a>
  );
}
