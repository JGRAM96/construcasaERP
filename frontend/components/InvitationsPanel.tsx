"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/apiClient";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SecondaryButton } from "@/components/ui/SecondaryButton";
import { Mail } from "lucide-react";

type Invitation = {
  id: string;
  organizationId: string;
  organizationName: string;
  role: string;
  expiresAt: string;
  token: string;
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  residente: "Residente",
  compras: "Compras",
  member: "Miembro",
  owner: "Propietario",
};

function formatDate(dateStr: string): string {
  if (!dateStr) return "";

  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export function InvitationsPanel() {
  const router = useRouter();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchInvitations = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<{ invitations: Invitation[] }>(
        "/organization/invitations/me"
      );
      setInvitations(data.invitations ?? []);
    } catch {
      setInvitations([]);
      setError("Error al cargar invitaciones");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvitations();
  }, []);

  const handleAccept = async (inv: Invitation) => {
    if (!inv.token?.trim()) {
      setError("Esta invitación no tiene token. Pide al administrador que reenvíe la invitación.");
      return;
    }
    setActionId(inv.id);
    setError(null);
    try {
      const res = await apiClient.post<{
        success: boolean;
        organizationId: string;
        role: string;
      }>(`/organization/invitations/accept`, { token: inv.token.trim() });
      if (res.success) {
        setInvitations((prev) => prev.filter((i) => i.id !== inv.id));
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al aceptar");
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (id: string) => {
    setActionId(id);
    setError(null);
    try {
      await apiClient.post(`/organization/invitations/${id}/decline`);
      setInvitations((prev) => prev.filter((inv) => inv.id !== id));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al rechazar");
    } finally {
      setActionId(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-lg bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 text-tuvia-dark/60 text-sm">
          <Mail className="w-4 h-4 animate-pulse" />
          Cargando invitaciones…
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-tuvia-dark mb-4 flex items-center gap-2">
        <Mail className="w-5 h-5 text-tuvia-primary" />
        Invitaciones pendientes
      </h2>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}

      {invitations.length === 0 ? (
        <p className="text-tuvia-dark/60 py-4">No tienes invitaciones pendientes</p>
      ) : (
      <div className="space-y-4">
        {invitations.map((inv) => (
          <div
            key={inv.id}
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-lg border border-slate-200 bg-slate-50/50"
          >
            <div className="min-w-0">
              <p className="font-medium text-tuvia-dark truncate">
                {inv.organizationName}
              </p>
              <p className="text-sm text-tuvia-dark/60 mt-0.5">
                Rol: {ROLE_LABELS[inv.role] ?? inv.role} · Expira:{" "}
                {formatDate(inv.expiresAt)}
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <PrimaryButton
                onClick={() => void handleAccept(inv)}
                disabled={actionId === inv.id}
                className="text-sm px-3 py-1.5"
              >
                {actionId === inv.id ? "…" : "Aceptar"}
              </PrimaryButton>
              <SecondaryButton
                onClick={() => handleReject(inv.id)}
                disabled={actionId === inv.id}
                className="text-sm px-3 py-1.5"
              >
                Rechazar
              </SecondaryButton>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
}
